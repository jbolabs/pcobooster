import { callForQuery } from "@pcobooster/client/query";
import type {
  PersonPosition,
  PositionPreference,
} from "@pcobooster/contracts/http/people-schemas";
import {
  mutationOptions,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { reportUnsaved } from "@/hooks/use-unblock-with-undo";
import { clearCachedPeopleDashboards } from "@/lib/people-dashboard-cache";
import { clearCachedPositionCandidates } from "@/lib/position-candidates-cache";
import { queryKeys } from "@/lib/query-keys";
import { holdWithUndo } from "@/lib/schedule/hold-with-undo";
import { productClient } from "@/product-client";

const removalKey = ["remove-person-position"];

/** A row for a position Planning Center hasn't saved yet has the position's id for its own. */
export const isSavingPosition = ({ id, positionId }: PersonPosition): boolean =>
  id === positionId;

/** The positions someone can be scheduled in, without those being taken from them. */
export const usePersonPositions = (personId: string) => {
  const removing = new Set(
    useMutationState({
      filters: { mutationKey: removalKey, status: "pending" },
      select: ({ state }) => String(state.variables),
    })
  );
  return useQuery({
    queryKey: queryKeys.personPositions(personId),
    queryFn: async (context) =>
      await callForQuery(context, productClient, (api) =>
        api.people.positions({ params: { personId } })
      ),
    select: (positions) => positions.filter(({ id }) => !removing.has(id)),
    staleTime: 5 * 60 * 1000,
  });
};

/** Who can fill a position is also in the People page, Weeks, and every list of candidates. */
const refreshPositions = (queryClient: QueryClient, personId: string) => {
  clearCachedPeopleDashboards();
  clearCachedPositionCandidates();
  for (const queryKey of [
    queryKeys.personPositions(personId),
    queryKeys.peopleDashboardRoster(),
    ["team-position-people"],
    ["people"],
    ["lineup-candidates"],
  ]) {
    void queryClient.invalidateQueries({ queryKey });
  }
};

const changePositions = async (
  queryClient: QueryClient,
  personId: string,
  change: (positions: PersonPosition[]) => PersonPosition[]
) => {
  const queryKey = queryKeys.personPositions(personId);
  await queryClient.cancelQueries({ queryKey });
  queryClient.setQueryData<PersonPosition[]>(queryKey, (current) =>
    current === undefined ? current : change(current)
  );
};

export type NewPersonPosition = Omit<
  PersonPosition,
  "id" | "schedulePreference" | "preferredWeeks"
>;

export const addPersonPositionOptions = (
  queryClient: QueryClient,
  personId: string
) =>
  mutationOptions({
    mutationFn: async ({ serviceTypeId, positionId }: NewPersonPosition) =>
      await productClient.run((api) =>
        api.people.addPosition({
          params: { personId },
          payload: { serviceTypeId, positionId },
        })
      ),
    onMutate: async (position) => {
      await changePositions(queryClient, personId, (positions) => [
        ...positions,
        {
          ...position,
          id: position.positionId,
          schedulePreference: null,
          preferredWeeks: [],
        },
      ]);
    },
    onSuccess: async ({ id }, { positionId }) => {
      await changePositions(queryClient, personId, (positions) =>
        positions.map((position) =>
          position.id === positionId ? { ...position, id } : position
        )
      );
    },
    onError: async (error, { positionId }) => {
      reportUnsaved(error);
      await changePositions(queryClient, personId, (positions) =>
        positions.filter(({ id }) => id !== positionId)
      );
    },
    onSettled: () => {
      refreshPositions(queryClient, personId);
    },
  });

export const useAddPersonPosition = (personId: string) =>
  useMutation(addPersonPositionOptions(useQueryClient(), personId));

export const useUpdatePersonPosition = (personId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    // In order, so the last choice is the one kept.
    scope: { id: `person-positions:${personId}` },
    mutationFn: async ({
      assignmentId,
      preference,
    }: {
      assignmentId: string;
      preference: PositionPreference;
    }) => {
      await productClient.run((api) =>
        api.people.updatePosition({
          params: { personId, assignmentId },
          payload: preference,
        })
      );
    },
    onMutate: async ({ assignmentId, preference }) => {
      await changePositions(queryClient, personId, (positions) =>
        positions.map((position) =>
          position.id === assignmentId
            ? {
                ...position,
                schedulePreference: preference.schedulePreference,
                preferredWeeks: [...preference.preferredWeeks],
              }
            : position
        )
      );
    },
    onError: reportUnsaved,
    // After a refusal, the read puts back what Planning Center has.
    onSettled: () => {
      refreshPositions(queryClient, personId);
    },
  });
};

const removePosition = async (
  queryClient: QueryClient,
  personId: string,
  assignmentId: string
) => {
  await productClient.run((api) =>
    api.people.removePosition({ params: { personId, assignmentId } })
  );
  await changePositions(queryClient, personId, (positions) =>
    positions.filter((position) => position.id !== assignmentId)
  );
  refreshPositions(queryClient, personId);
};

/** Undoes a position just given. */
export const takeBackPosition = async (
  queryClient: QueryClient,
  personId: string,
  assignmentId: string
): Promise<void> => {
  try {
    await removePosition(queryClient, personId, assignmentId);
  } catch {
    toast.error("Couldn’t undo. They still have the position.");
  }
};

/** Takes the position off the page now, and out of Planning Center once Undo has passed. */
export const useRemovePersonPosition = (personId: string) => {
  const queryClient = useQueryClient();
  return ({ id, positionName }: PersonPosition) => {
    holdWithUndo(
      `person-position:${id}`,
      `${positionName} removed`,
      async (undone) => {
        const removal = queryClient.getMutationCache().build(queryClient, {
          mutationKey: removalKey,
          mutationFn: async (assignmentId: string) => {
            if (await undone) {
              return;
            }
            await removePosition(queryClient, personId, assignmentId);
          },
        });
        try {
          await removal.execute(id);
        } catch (error) {
          reportUnsaved(
            error instanceof Error ? error : new Error("Unknown failure")
          );
          refreshPositions(queryClient, personId);
        }
      }
    );
  };
};
