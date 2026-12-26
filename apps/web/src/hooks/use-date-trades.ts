import { findDateTrades } from "@pcobooster/planning-center-models/date-trades";
import type { DateTrade } from "@pcobooster/planning-center-models/date-trades";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { useWeeks } from "@/hooks/use-weeks";
import { queryKeys } from "@/lib/query-keys";
import { loadSeatPeople } from "@/lib/schedule/seat-people";
import type { PickerSeat } from "@/lib/schedule/seat-people";

/**
 * Who could trade dates with someone: people on the same position in the coming weeks who are
 * free on this date, on dates when this person is free.
 */
export const useDateTrades = (seat: PickerSeat, personId: string) => {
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
    queryKey: queryKeys.dateTrades(planId, position.id, personId),
    queryFn: async (): Promise<DateTrade[]> => {
      const free = await loadSeatPeople(queryClient, seat);
      const trades = findDateTrades({
        planId,
        position,
        personId,
        freeIds: new Set(free.map(({ id }) => id)),
        plans,
      });
      const dates = new Map(trades.map((trade) => [trade.planId, trade]));
      const freePlans = new Set(
        await Promise.all(
          [...dates.values()].map(async (trade) => {
            const people = await loadSeatPeople(queryClient, {
              serviceTypeId,
              planId: trade.planId,
              dateKey: trade.dateKey,
              position: trade.position,
            });
            return people.some(({ id }) => id === personId)
              ? trade.planId
              : null;
          })
        )
      );
      return trades.filter((trade) => freePlans.has(trade.planId));
    },
    enabled: plansQuery.isSuccess && plans.length === weeks.length,
    gcTime: 0,
    staleTime: Number.POSITIVE_INFINITY,
  });
  return {
    trades: query.data,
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
