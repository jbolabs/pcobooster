/** The signed-in person's own requests, services, and blocked days: reads and optimistic edits. */
import { callForQuery } from "@pcobooster/client/query";
import type {
  MyBlockout,
  MyBlockoutDatesPage,
  MyBlockoutsPage,
} from "@pcobooster/contracts/http/my-schedule";
import type {
  MyPastYearPage,
  MySchedulePage,
} from "@pcobooster/contracts/http/people-schemas";
import { blockoutEffects } from "@pcobooster/planning-center-models/my-schedule";
import type { QueryFunctionContext } from "@tanstack/react-query";

import type { ProductClientContextValue } from "../../app-shell/queries";

export type MyScheduleEntry = MySchedulePage["entries"][number];

const STALE_MS = 60_000;
/** Past plans hardly change, and nobody waits on the notes made from them. */
const PAST_YEAR_STALE_MS = 600_000;

interface ProviderPage {
  readonly nextOffset: number | null;
}

/** Reads every page in turn; each is its own call within the API's request budget. */
const readPages = async <Page extends ProviderPage>(
  read: (offset: number) => Promise<Page>,
  offset = 0
): Promise<Page[]> => {
  const page = await read(offset);
  return page.nextOffset === null
    ? [page]
    : [page, ...(await readPages(read, page.nextOffset))];
};

/** Whole lists, kept in their procedure's own page shape so they can be saved on the device. */
export const myScheduleReads = {
  schedule: ({ client, scope }: ProductClientContextValue) => ({
    queryKey: [scope, "people.mySchedule"] as const,
    queryFn: async (context: QueryFunctionContext): Promise<MySchedulePage> => {
      const pages = await readPages(
        async (offset) =>
          await callForQuery(context, client, (api) =>
            api.people.mySchedule({ query: { offset } })
          )
      );
      return {
        entries: pages.flatMap(({ entries }) => entries),
        nextOffset: null,
      };
    },
    staleTime: STALE_MS,
  }),
  /** Every plan of the past year, or a failure: a part of it would call a song new that isn't. */
  pastYear: ({ client, scope }: ProductClientContextValue) => ({
    queryKey: [scope, "people.myPastYear"] as const,
    queryFn: async (context: QueryFunctionContext): Promise<MyPastYearPage> => {
      const pages = await readPages(
        async (offset) =>
          await callForQuery(context, client, (api) =>
            api.people.myPastYear({ query: { offset } })
          )
      );
      return {
        entries: pages.flatMap(({ entries }) => entries),
        nextOffset: null,
      };
    },
    staleTime: PAST_YEAR_STALE_MS,
  }),
  blockouts: ({ client, scope }: ProductClientContextValue) => ({
    queryKey: [scope, "mySchedule.blockouts"] as const,
    queryFn: async (
      context: QueryFunctionContext
    ): Promise<MyBlockoutsPage> => {
      const pages = await readPages(
        async (offset) =>
          await callForQuery(context, client, (api) =>
            api.mySchedule.blockouts({ query: { offset } })
          )
      );
      return {
        blockouts: pages.flatMap(({ blockouts }) => blockouts),
        nextOffset: null,
      };
    },
    staleTime: STALE_MS,
  }),
  blockoutDates: (
    { client, scope }: ProductClientContextValue,
    blockoutId: string
  ) => ({
    queryKey: [scope, "mySchedule.blockoutDates", blockoutId] as const,
    queryFn: async (
      context: QueryFunctionContext
    ): Promise<MyBlockoutDatesPage> => {
      const pages = await readPages(
        async (offset) =>
          await callForQuery(context, client, (api) =>
            api.mySchedule.blockoutDates({
              params: { blockoutId },
              query: { offset },
            })
          )
      );
      return { dates: pages.flatMap(({ dates }) => dates), nextOffset: null };
    },
    staleTime: STALE_MS,
  }),
};

/** The schedule once a request is answered: accepted ones move to coming up, declined ones go. */
export const withAnswer = (
  schedule: MySchedulePage,
  entryId: string,
  answer: "accept" | "decline"
): MySchedulePage => ({
  ...schedule,
  entries: schedule.entries.flatMap((entry) => {
    if (entry.id !== entryId) {
      return [entry];
    }
    return answer === "accept"
      ? [{ ...entry, status: "confirmed" as const }]
      : [];
  }),
});

/** The schedule once days are blocked: Planning Center declines the unanswered requests on them. */
export const withoutBlockedRequests = (
  schedule: MySchedulePage,
  blockout: MyBlockout,
  orgTimeZone: string
): MySchedulePage => {
  const { declined } = blockoutEffects(blockout, schedule.entries, orgTimeZone);
  const declinedIds = new Set(declined.map(({ id }) => id));
  return {
    ...schedule,
    entries: schedule.entries.filter(({ id }) => !declinedIds.has(id)),
  };
};
