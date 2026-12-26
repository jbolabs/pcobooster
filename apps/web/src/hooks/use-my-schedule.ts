import { callForQuery } from "@pcobooster/client/query";
import type {
  MyBlockout,
  MyBlockoutDate,
} from "@pcobooster/contracts/http/my-schedule";
import type { MySchedulePage } from "@pcobooster/contracts/http/people-schemas";
import { listBlockouts } from "@pcobooster/planning-center-models/my-schedule";
import {
  useMutationState,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { QueryFunctionContext } from "@tanstack/react-query";

import { useMyScheduledServices } from "@/hooks/use-my-scheduled-services";
import { useUnblockingIds } from "@/hooks/use-unblock-with-undo";
import { queryKeys } from "@/lib/query-keys";
import { refreshOnReturn } from "@/lib/refresh-on-return";
import { productClient } from "@/product-client";

export type MyScheduleEntry = MySchedulePage["entries"][number];

export const acceptMutationKey = ["acceptRequests"];

/** Positions accepted together, whose acceptance can still be undone or isn't saved yet. */
const useAcceptingIds = (): ReadonlySet<string> =>
  new Set(
    useMutationState({
      filters: { mutationKey: acceptMutationKey, status: "pending" },
      select: ({ state }) => String(state.variables).split(","),
    }).flat()
  );

const STALE_MS = 60 * 1000;

/** Reads every page in turn; each is its own call within the API's request budget. */
const readBlockouts = async (
  context: QueryFunctionContext,
  offset = 0
): Promise<MyBlockout[]> => {
  const page = await callForQuery(context, productClient, (api) =>
    api.mySchedule.blockouts({ query: { offset } })
  );
  return page.nextOffset === null
    ? page.blockouts
    : [...page.blockouts, ...(await readBlockouts(context, page.nextOffset))];
};

const readBlockoutDates = async (
  context: QueryFunctionContext,
  blockoutId: string,
  offset = 0
): Promise<MyBlockoutDate[]> => {
  const page = await callForQuery(context, productClient, (api) =>
    api.mySchedule.blockoutDates({ params: { blockoutId }, query: { offset } })
  );
  return page.nextOffset === null
    ? page.dates
    : [
        ...page.dates,
        ...(await readBlockoutDates(context, blockoutId, page.nextOffset)),
      ];
};

/** The signed-in person's requests, upcoming services, and blockouts. */
export const useMySchedule = () => {
  const queryClient = useQueryClient();
  const scheduleQuery = useMyScheduledServices();
  const blockoutsQuery = useQuery({
    queryKey: queryKeys.myBlockouts(),
    queryFn: async (context) => await readBlockouts(context),
    staleTime: STALE_MS,
    refetchOnWindowFocus: refreshOnReturn(queryClient),
  });
  const unblocking = useUnblockingIds();
  const blockouts = (blockoutsQuery.data ?? []).filter(
    ({ id }) => !unblocking.has(id)
  );
  const repeating = blockouts.filter(({ repeats }) => repeats);
  const dateQueries = useQueries({
    queries: repeating.map(({ id }) => ({
      queryKey: queryKeys.myBlockoutDates(id),
      queryFn: async (context: QueryFunctionContext) =>
        await readBlockoutDates(context, id),
      staleTime: STALE_MS,
    })),
  });
  const datesById = new Map(
    repeating.map(({ id }, index) => [id, dateQueries[index]?.data ?? []])
  );
  const accepting = useAcceptingIds();
  const entries = scheduleQuery.entries.map((entry) =>
    accepting.has(entry.id) ? { ...entry, status: "confirmed" as const } : entry
  );
  return {
    scheduleQuery,
    blockoutsQuery,
    failedDatesQuery: dateQueries.find(({ error }) => error !== null),
    pending: entries.filter(({ status }) => status === "pending"),
    confirmed: entries.filter(({ status }) => status === "confirmed"),
    entries,
    blockouts: listBlockouts(blockouts, datesById),
    /** Every blocked stretch, with repeating blockouts expanded to their dates. */
    blockedDates: [
      ...blockouts.filter(({ repeats }) => !repeats),
      ...dateQueries.flatMap((query, index) =>
        (query.data ?? []).map((date) => ({
          ...date,
          reason: repeating[index]?.reason ?? "",
        }))
      ),
    ],
  };
};
