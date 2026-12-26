import { failureMessage } from "@pcobooster/client/product-client";
import { AlreadyScheduled } from "@pcobooster/contracts/faults/already-scheduled";
import { Conflict } from "@pcobooster/contracts/faults/conflict";
import { PositionMismatch } from "@pcobooster/contracts/faults/position-mismatch";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { mutationOptions } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";

import {
  cancelScheduleMutationQueries,
  createOptimisticPlanPersonId,
  invalidateCandidateHistoryQueries,
  isMissingPlanPersonError,
  optimisticallyMovePlanPerson,
  optimisticallySchedulePerson,
  optimisticallyUnschedulePlanPerson,
  optimisticallyUpdatePlanPersonStatus,
  reconcileOptimisticPlanPersonId,
  restoreScheduleCaches,
  settleScheduleMutationQueries,
} from "@/hooks/use-schedule-cache-optimism";
import type {
  OptimisticPlanPersonStatusCode,
  OptimisticSchedulePerson,
  OptimisticScheduleSlot,
  ScheduleMutationInvalidateContext,
} from "@/hooks/use-schedule-cache-optimism";
import { savedPlanTimes } from "@/lib/plan-cache";
import { queryKeys, scheduleMutationKey } from "@/lib/query-keys";
import { sendHeldRemovals } from "@/lib/schedule/held-removals";
import { productClient } from "@/product-client";

/** Why someone couldn't be added, in words for the person who tried. */
export const formatScheduleClientError = (error: Error): string => {
  if (error instanceof PositionMismatch) {
    const { selected, created } = error.details;
    return `Created in "${created.teamPositionName}" instead of "${selected.teamName} - ${selected.positionName}".`;
  }
  return failureMessage(error, "Couldn’t schedule them.");
};

export interface AssignPersonInput {
  slot: OptimisticScheduleSlot & {
    teamName?: string | null;
    positionName?: string | null;
  };
  person: OptimisticSchedulePerson;
  /** Someone who isn't on the position's roster. */
  oneOff?: boolean;
}

const assignPerson = async (
  { slot, person, oneOff = false }: AssignPersonInput,
  replaces?: { planPersonId: string; personId?: string }
) =>
  await productClient.run((api) =>
    api.schedule.assign({
      params: { serviceTypeId: slot.serviceTypeId, planId: slot.planId },
      payload: {
        personId: person.id,
        teamId: slot.teamId,
        positionId: slot.positionId,
        teamName: slot.teamName ?? undefined,
        positionName: slot.positionName ?? undefined,
        oneOff,
        replaces,
      },
    })
  );

/**
 * Adds someone to a position. They show on it in every cached list at once, and come off again
 * if Planning Center refuses. `onApplied` runs as soon as they show.
 */
export const assignPersonMutationOptions = (
  queryClient: QueryClient,
  { onApplied }: { onApplied?: () => void } = {}
) =>
  mutationOptions({
    mutationKey: scheduleMutationKey,
    mutationFn: async (input: AssignPersonInput) => {
      await sendHeldRemovals();
      return await assignPerson(input);
    },
    onMutate: async ({ slot, person }) => {
      const optimisticPlanPersonId = createOptimisticPlanPersonId(
        slot,
        person.id
      );
      await cancelScheduleMutationQueries(queryClient, slot);
      const snapshot = optimisticallySchedulePerson(
        queryClient,
        slot,
        person,
        optimisticPlanPersonId
      );
      onApplied?.();
      return { optimisticPlanPersonId, snapshot };
    },
    onSuccess: (result, { slot, person }, { optimisticPlanPersonId }) => {
      if (isNonEmptyString(result.data.id)) {
        reconcileOptimisticPlanPersonId(
          queryClient,
          optimisticPlanPersonId,
          result.data.id
        );
      }
      settleScheduleMutationQueries(queryClient, {
        ...slot,
        personId: person.id,
      });
    },
    onError: (error, { slot }, context) => {
      // They are on the position after all, so what is on screen is right.
      if (error instanceof AlreadyScheduled) {
        settleScheduleMutationQueries(queryClient, slot);
        return;
      }
      restoreScheduleCaches(queryClient, context?.snapshot);
      if (error instanceof PositionMismatch) {
        settleScheduleMutationQueries(queryClient, {
          serviceTypeId: slot.serviceTypeId,
          planId: slot.planId,
        });
      }
    },
  });

export interface RemovePlanPersonInput {
  planPersonId: string;
  context?: ScheduleMutationInvalidateContext;
}

export const removePlanPerson = async ({
  planPersonId,
  context,
}: RemovePlanPersonInput) =>
  await productClient.run((api) =>
    api.schedule.remove({
      params: { planPersonId },
      query: {
        serviceTypeId: context?.serviceTypeId ?? undefined,
        personId: context?.personId ?? undefined,
        planId: context?.planId ?? undefined,
      },
    })
  );

const NOT_UNDONE = Promise.resolve(false);

/**
 * Takes someone off a plan at once, and puts them back if Planning Center refuses or it was
 * undone; nothing is written until `undone` settles.
 */
export const removePlanPersonMutationOptions = (
  queryClient: QueryClient,
  undone: Promise<boolean> = NOT_UNDONE,
  remove: typeof removePlanPerson = removePlanPerson
) =>
  mutationOptions({
    mutationKey: scheduleMutationKey,
    mutationFn: async (input: RemovePlanPersonInput) =>
      (await undone) ? null : await remove(input),
    onMutate: async ({ planPersonId, context }) => {
      await cancelScheduleMutationQueries(queryClient, context ?? {});
      return {
        snapshot: optimisticallyUnschedulePlanPerson(queryClient, planPersonId),
      };
    },
    onSuccess: (removed, { context }, { snapshot }) => {
      if (removed === null) {
        restoreScheduleCaches(queryClient, snapshot);
        return;
      }
      settleScheduleMutationQueries(queryClient, context ?? {});
    },
    onError: (error, variables, context) => {
      restoreScheduleCaches(queryClient, context?.snapshot);
      if (isMissingPlanPersonError(error)) {
        settleScheduleMutationQueries(queryClient, variables.context ?? {});
      }
    },
  });

export interface ReplacePersonInput extends AssignPersonInput {
  /** Who comes off the position. */
  replaced: { planPersonId: string; personId?: string };
}

const replacePerson = async ({ replaced, ...input }: ReplacePersonInput) =>
  await assignPerson(input, replaced);

/**
 * Puts someone in another person's place at once, on the same terms as a removal. One request
 * does both, so leaving the page can't take someone off without adding the other.
 */
export const replacePersonMutationOptions = (
  queryClient: QueryClient,
  undone: Promise<boolean> = NOT_UNDONE,
  replace: typeof replacePerson = replacePerson
) =>
  mutationOptions({
    mutationKey: scheduleMutationKey,
    mutationFn: async (input: ReplacePersonInput) =>
      (await undone) ? null : await replace(input),
    onMutate: async ({ slot, person, replaced }) => {
      await cancelScheduleMutationQueries(queryClient, slot);
      const optimisticPlanPersonId = createOptimisticPlanPersonId(
        slot,
        person.id
      );
      return {
        optimisticPlanPersonId,
        removed: optimisticallyUnschedulePlanPerson(
          queryClient,
          replaced.planPersonId
        ),
        added: optimisticallySchedulePerson(
          queryClient,
          slot,
          person,
          optimisticPlanPersonId
        ),
      };
    },
    onSuccess: (
      result,
      { slot, person, replaced },
      { optimisticPlanPersonId, removed, added }
    ) => {
      if (result === null) {
        restoreScheduleCaches(queryClient, added);
        restoreScheduleCaches(queryClient, removed);
        return;
      }
      reconcileOptimisticPlanPersonId(
        queryClient,
        optimisticPlanPersonId,
        result.data.id
      );
      for (const personId of [person.id, replaced.personId]) {
        settleScheduleMutationQueries(queryClient, { ...slot, personId });
      }
    },
    onError: (error, { slot, person, replaced }, context) => {
      if (!(error instanceof AlreadyScheduled)) {
        restoreScheduleCaches(queryClient, context?.added);
        // Past this point the first person is off the plan, whatever became of the second.
        if (!(error instanceof Conflict || error instanceof PositionMismatch)) {
          restoreScheduleCaches(queryClient, context?.removed);
        }
      }
      for (const personId of [person.id, replaced.personId]) {
        settleScheduleMutationQueries(queryClient, { ...slot, personId });
      }
    },
  });

export interface UpdatePlanPersonStatusInput {
  planPersonId: string;
  status: OptimisticPlanPersonStatusCode;
  context?: ScheduleMutationInvalidateContext;
}

/** Changes someone's answer at once, on the same terms as a removal. */
export const updatePlanPersonStatusMutationOptions = (
  queryClient: QueryClient,
  undone: Promise<boolean> = NOT_UNDONE
) =>
  mutationOptions({
    mutationKey: scheduleMutationKey,
    mutationFn: async ({
      planPersonId,
      status,
      context,
    }: UpdatePlanPersonStatusInput) =>
      (await undone)
        ? null
        : await productClient.run((api) =>
            api.schedule.updateStatus({
              params: { planPersonId },
              payload: {
                status,
                serviceTypeId: context?.serviceTypeId ?? undefined,
                personId: context?.personId ?? undefined,
                planId: context?.planId ?? undefined,
              },
            })
          ),
    onMutate: async ({ planPersonId, status, context }) => {
      await cancelScheduleMutationQueries(queryClient, context ?? {});
      return {
        snapshot: optimisticallyUpdatePlanPersonStatus(
          queryClient,
          planPersonId,
          status
        ),
      };
    },
    onSuccess: (saved, { context }, { snapshot }) => {
      if (saved === null) {
        restoreScheduleCaches(queryClient, snapshot);
        return;
      }
      settleScheduleMutationQueries(queryClient, context ?? {});
    },
    onError: (error, variables, context) => {
      restoreScheduleCaches(queryClient, context?.snapshot);
      if (isMissingPlanPersonError(error)) {
        settleScheduleMutationQueries(queryClient, variables.context ?? {});
      }
    },
  });

export interface MovePlanPersonInput {
  planPersonId: string;
  personId: string;
  to: OptimisticScheduleSlot & { teamName: string; positionName: string };
}

const movePlanPerson = async ({
  planPersonId,
  personId,
  to: { serviceTypeId, planId, teamId, positionName },
}: MovePlanPersonInput) =>
  await productClient.run((api) =>
    api.schedule.move({
      params: { planPersonId },
      payload: { serviceTypeId, planId, personId, teamId, positionName },
    })
  );

/** Puts someone on another position of their team at once, on the same terms as a removal. */
export const movePlanPersonMutationOptions = (
  queryClient: QueryClient,
  undone: Promise<boolean> = NOT_UNDONE,
  move: typeof movePlanPerson = movePlanPerson
) => {
  const settle = ({ personId, to }: MovePlanPersonInput) => {
    settleScheduleMutationQueries(queryClient, {
      serviceTypeId: to.serviceTypeId,
      planId: to.planId,
      personId,
    });
  };
  return mutationOptions({
    mutationKey: scheduleMutationKey,
    mutationFn: async (input: MovePlanPersonInput) =>
      (await undone) ? null : await move(input),
    onMutate: async ({ planPersonId, to }) => {
      await cancelScheduleMutationQueries(queryClient, to);
      return {
        snapshot: optimisticallyMovePlanPerson(queryClient, planPersonId, to),
      };
    },
    onSuccess: (moved, input, { snapshot }) => {
      if (moved === null) {
        restoreScheduleCaches(queryClient, snapshot);
      }
      // After Undo too: the plan may still show the empty position they came back from.
      settle(input);
    },
    onError: (_error, input, context) => {
      restoreScheduleCaches(queryClient, context?.snapshot);
      settle(input);
    },
  });
};

/** Sets which of the plan's times someone serves in every cached lineup, where `when` allows it. */
const setAssignedTimes = (
  queryClient: QueryClient,
  planPersonId: string,
  timeIds: string[],
  when: (current: string[] | undefined) => boolean = () => true
) => {
  queryClient.setQueriesData<TeamPositionGroup[]>(
    { queryKey: ["team-positions"] },
    (groups) =>
      groups?.map((group) => ({
        ...group,
        positions: group.positions.map((position) =>
          position.filledPeople?.some(
            (person) => person.planPersonId === planPersonId
          ) === true
            ? {
                ...position,
                filledPeople: position.filledPeople.map((person) =>
                  person.planPersonId === planPersonId &&
                  when(person.assignedTimeIds)
                    ? { ...person, assignedTimeIds: timeIds }
                    : person
                ),
              }
            : position
        ),
      }))
  );
};

export interface UpdatePlanPersonTimesInput {
  serviceTypeId: string;
  planId: string;
  planPersonId: string;
  personId: string;
  timeIds: string[];
  /** The times they had, to go back to if Planning Center refuses. */
  previousTimeIds: string[];
}

const updatePlanPersonTimes = async ({
  serviceTypeId,
  planId,
  planPersonId,
  personId,
  timeIds,
}: UpdatePlanPersonTimesInput) =>
  await productClient.run((api) =>
    api.planPeople.updateTimes({
      params: { planPersonId, serviceTypeId, planId },
      payload: { personId, planTimeIds: timeIds },
    })
  );

/** Changes which of the plan's times someone serves at once, and puts them back if refused. */
export const updatePlanPersonTimesMutationOptions = (
  queryClient: QueryClient,
  update: typeof updatePlanPersonTimes = updatePlanPersonTimes
) =>
  mutationOptions({
    mutationKey: scheduleMutationKey,
    mutationFn: update,
    onMutate: async ({
      serviceTypeId,
      planId,
      planPersonId,
      timeIds,
    }: UpdatePlanPersonTimesInput) => {
      await cancelScheduleMutationQueries(queryClient, {
        serviceTypeId,
        planId,
      });
      setAssignedTimes(queryClient, planPersonId, timeIds);
    },
    onSuccess: (_saved, { serviceTypeId, planId, personId }) => {
      savedPlanTimes.clear();
      settleScheduleMutationQueries(queryClient, {
        serviceTypeId,
        planId,
        personId,
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.planTimes(serviceTypeId, planId),
      });
      void invalidateCandidateHistoryQueries(queryClient);
    },
    onError: (_error, { planPersonId, timeIds, previousTimeIds }) => {
      // Times changed again since are left alone.
      setAssignedTimes(
        queryClient,
        planPersonId,
        previousTimeIds,
        (current) => current?.join(",") === timeIds.join(",")
      );
    },
  });
