import { findDateChanges } from "@pcobooster/planning-center-models/date-changes";
import type { DateChange } from "@pcobooster/planning-center-models/date-changes";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { useWeeks } from "@/hooks/use-weeks";
import { queryKeys } from "@/lib/query-keys";
import { loadSeatPeople } from "@/lib/schedule/seat-people";
import type { PickerSeat } from "@/lib/schedule/seat-people";

/**
 * The dates someone could have instead of theirs in the coming weeks, all ones they are free on:
 * from people on the same position who are free on this date, or where the position is open.
 */
export const useDateChanges = (seat: PickerSeat, personId: string) => {
  const queryClient = useQueryClient();
  const { serviceTypeId, planId, position } = seat;
  const { weeks, plansQuery, error, isRetrying, retryFailed } =
    useWeeks(serviceTypeId);
  // Only plans read just now: a saved copy can still list someone who has come off.
  const plans = weeks.flatMap(({ plan, dateKey, groups, current }) =>
    groups !== undefined && current
      ? [{ planId: plan.id, dateKey, groups }]
      : []
  );
  const query = useQuery({
    queryKey: queryKeys.dateChanges(planId, position.id, personId),
    queryFn: async (): Promise<DateChange[]> => {
      const free = await loadSeatPeople(queryClient, seat);
      const changes = findDateChanges({
        planId,
        position,
        personId,
        freeIds: new Set(free.map(({ id }) => id)),
        plans,
      });
      const dates = new Map(changes.map((change) => [change.planId, change]));
      const freePlans = new Set(
        await Promise.all(
          [...dates.values()].map(async (change) => {
            const people = await loadSeatPeople(queryClient, {
              serviceTypeId,
              planId: change.planId,
              dateKey: change.dateKey,
              position: change.position,
            });
            return people.some(({ id }) => id === personId)
              ? change.planId
              : null;
          })
        )
      );
      return changes.filter((change) => freePlans.has(change.planId));
    },
    enabled: plansQuery.isSuccess && plans.length === weeks.length,
    gcTime: 0,
    staleTime: Number.POSITIVE_INFINITY,
  });
  return {
    changes: query.data,
    error: plansQuery.error ?? error ?? query.error,
    isRetrying: isRetrying || plansQuery.isFetching || query.isFetching,
    retry: () => {
      if (plansQuery.isError) {
        void plansQuery.refetch();
      }
      retryFailed();
      if (query.isError) {
        void query.refetch();
      }
    },
  };
};
