import { callForQuery } from "@pcobooster/client/query";
import type {
  MyBlockout,
  MyBlockoutDate,
} from "@pcobooster/contracts/http/my-schedule";
import type { MySchedulePage } from "@pcobooster/contracts/http/people-schemas";
import { useQueries, useQuery } from "@tanstack/react-query";
import type { QueryFunctionContext } from "@tanstack/react-query";

import { useMyScheduledServices } from "@/hooks/use-my-scheduled-services";
import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

export type MyScheduleEntry = MySchedulePage["entries"][number];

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
  const scheduleQuery = useMyScheduledServices();
  const blockoutsQuery = useQuery({
    queryKey: queryKeys.myBlockouts(),
    queryFn: async (context) => await readBlockouts(context),
    staleTime: STALE_MS,
  });
  const blockouts = blockoutsQuery.data ?? [];
  const repeating = blockouts.filter(({ repeats }) => repeats);
  const dateQueries = useQueries({
    queries: repeating.map(({ id }) => ({
      queryKey: queryKeys.myBlockoutDates(id),
      queryFn: async (context: QueryFunctionContext) =>
        await readBlockoutDates(context, id),
      staleTime: STALE_MS,
    })),
  });
  const nextDates = new Map(
    dateQueries.flatMap(({ data = [] }, index) => {
      const blockout = repeating[index];
      const [next] = data.toSorted((left, right) =>
        left.startDay.localeCompare(right.startDay)
      );
      return blockout === undefined || next === undefined
        ? []
        : [[blockout.id, next] as const];
    })
  );
  const { entries } = scheduleQuery;
  return {
    scheduleQuery,
    blockoutsQuery,
    failedDatesQuery: dateQueries.find(({ error }) => error !== null),
    pending: entries.filter(({ status }) => status === "pending"),
    confirmed: entries.filter(({ status }) => status === "confirmed"),
    entries,
    /** A repeating blockout is listed under its next dates. */
    blockouts: blockouts
      .map((blockout) => ({
        ...blockout,
        ...nextDates.get(blockout.id),
        id: blockout.id,
      }))
      .toSorted((left, right) => left.startDay.localeCompare(right.startDay)),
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
