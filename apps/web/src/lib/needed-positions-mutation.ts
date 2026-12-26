import type {
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { mutationOptions } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";

import { savedTeamPositions } from "@/lib/plan-cache";
import { queryKeys, scheduleMutationKey } from "@/lib/query-keys";

interface NeededPositionEdit {
  position: TeamPosition;
  change: "add" | "remove";
}

const planMutationKey = (serviceTypeId: string, planId: string) =>
  [...scheduleMutationKey, "needed-positions", serviceTypeId, planId] as const;

/** Changes a position's open slots on screen; returns by how many, to take back on failure. */
const updateOpenSlots = (
  queryClient: QueryClient,
  { serviceTypeId, planId }: { serviceTypeId: string; planId: string },
  position: Pick<TeamPosition, "id" | "teamId">,
  update: (open: number) => number
): number => {
  let delta = 0;
  queryClient.setQueryData<TeamPositionGroup[]>(
    queryKeys.teamPositions(serviceTypeId, planId, null),
    (groups) =>
      groups?.map((group) =>
        group.teamId === position.teamId
          ? {
              ...group,
              positions: group.positions.map((candidate) => {
                if (candidate.id !== position.id) {
                  return candidate;
                }
                const previous = candidate.neededCount ?? 0;
                const neededCount = Math.max(0, update(previous));
                delta = neededCount - previous;
                return { ...candidate, neededCount };
              }),
            }
          : group
      )
  );
  return delta;
};

/** Reads the plan again once its last open-slot change is saved. */
const settleOpenSlots = async (
  queryClient: QueryClient,
  { serviceTypeId, planId }: { serviceTypeId: string; planId: string }
): Promise<void> => {
  savedTeamPositions.clear();
  const mutationKey = planMutationKey(serviceTypeId, planId);
  if (queryClient.isMutating({ mutationKey }) === 1) {
    await queryClient.invalidateQueries({
      queryKey: queryKeys.teamPositions(serviceTypeId, planId, null),
    });
  }
};

export interface CloseSpotsInput {
  serviceTypeId: string;
  planId: string;
  position: TeamPosition;
  /** How many open slots to close. */
  count: number;
}

/**
 * Closes a position's open slots on screen at once, and opens them again there if Planning
 * Center refuses or it was undone; nothing is written until `undone` settles.
 */
export const closeSpotsMutationOptions = (
  queryClient: QueryClient,
  { serviceTypeId, planId }: Pick<CloseSpotsInput, "serviceTypeId" | "planId">,
  undone: Promise<boolean>,
  close: (input: CloseSpotsInput) => Promise<{ openCount: number }>
) => {
  const plan = { serviceTypeId, planId };
  const reopen = (position: TeamPosition, delta: number) => {
    updateOpenSlots(queryClient, plan, position, (open) => open - delta);
  };
  return mutationOptions({
    mutationKey: planMutationKey(serviceTypeId, planId),
    mutationFn: async (input: CloseSpotsInput) =>
      (await undone) ? null : await close(input),
    onMutate: async ({ position, count }) => {
      await queryClient.cancelQueries({
        queryKey: queryKeys.teamPositions(serviceTypeId, planId, null),
      });
      return {
        delta: updateOpenSlots(
          queryClient,
          plan,
          position,
          (open) => open - count
        ),
      };
    },
    onError: (_error, { position }, context) => {
      reopen(position, context?.delta ?? 0);
    },
    onSuccess: (result, { position }, { delta }) => {
      if (result === null) {
        reopen(position, delta);
      }
    },
    onSettled: async () => {
      await settleOpenSlots(queryClient, plan);
    },
  });
};

export const neededPositionsMutationOptions = (
  queryClient: QueryClient,
  serviceTypeId: string,
  planId: string,
  adjust: (edit: NeededPositionEdit) => Promise<{ openCount: number }>,
  {
    onError: showFailure,
    onClosed,
  }: {
    onError: (error: Error) => void;
    /** The position's last open slot was removed. */
    onClosed: (position: TeamPosition) => void;
  }
) => {
  const queryKey = queryKeys.teamPositions(serviceTypeId, planId, null);
  const mutationKey = planMutationKey(serviceTypeId, planId);
  const plan = { serviceTypeId, planId };
  const updatePosition = (
    position: NeededPositionEdit["position"],
    update: (open: number) => number
  ) => updateOpenSlots(queryClient, plan, position, update);
  return mutationOptions({
    mutationKey,
    scope: { id: `needed-positions:${serviceTypeId}:${planId}` },
    mutationFn: adjust,
    onMutate: async ({ position, change }: NeededPositionEdit) => {
      await queryClient.cancelQueries({ queryKey });
      return {
        delta: updatePosition(
          position,
          (open) => open + (change === "add" ? 1 : -1)
        ),
      };
    },
    onError: (error, { position }, context) => {
      updatePosition(position, (open) => open - (context?.delta ?? 0));
      showFailure(error);
    },
    onSuccess: ({ openCount }, { position, change }) => {
      if (queryClient.isMutating({ mutationKey }) === 1) {
        updatePosition(position, () => openCount);
      }
      if (change === "remove" && openCount === 0) {
        onClosed(position);
      }
    },
    onSettled: async () => {
      await settleOpenSlots(queryClient, plan);
    },
  });
};
