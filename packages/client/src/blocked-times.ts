import type { ProductClient } from "@pcobooster/client/product-client";
import {
  callForQuery,
  isQueryFresh,
  speculativeQuery,
} from "@pcobooster/client/query";
import type { QuietReads } from "@pcobooster/client/quiet-reads";
import type { BlockedTimesBatch } from "@pcobooster/contracts/http/people-schemas";
import { PEOPLE_BLOCKED_TIMES_BATCH_SIZE } from "@pcobooster/contracts/people";
import type { BlockedTime } from "@pcobooster/planning-center-models/blocked-times";
import type {
  QueryClient,
  QueryFunctionContext,
  QueryKey,
} from "@tanstack/query-core";

export interface BlockedTimesWindow {
  readonly from: string;
  readonly to: string;
}

/**
 * When one batch of people is blocked out in the window. Follows `deferredPersonIds` until
 * everyone is read; every call finishes someone.
 */
export const fetchBlockedTimes = async (
  context: QueryFunctionContext,
  client: Pick<ProductClient, "run">,
  personIds: readonly string[],
  window: BlockedTimesWindow
): Promise<BlockedTimesBatch["people"]> => {
  const { people, deferredPersonIds } = await callForQuery(
    context,
    client,
    (api) =>
      api.people.blockedTimes({
        query: { personIds: [...personIds], ...window },
      })
  );
  return deferredPersonIds.length === 0
    ? people
    : [
        ...people,
        ...(await fetchBlockedTimes(
          context,
          client,
          deferredPersonIds,
          window
        )),
      ];
};

const DAY_MS = 24 * 60 * 60 * 1000;
/** Early enough for a rehearsal in the days before today's service. */
const SPAN_DAYS_BEFORE_TODAY = 14;
const SPAN_DAYS_AFTER_TODAY = 366;

/**
 * The dates to read a person's blockouts for. Planning Center lists all of them whatever the
 * dates, so every upcoming plan asks for the same year and shares one answer. A window outside
 * it is read as it is.
 */
export const sharedBlockedTimesSpan = (
  window: BlockedTimesWindow,
  now: number
): BlockedTimesWindow => {
  const today = Math.floor(now / DAY_MS) * DAY_MS;
  const from = today - SPAN_DAYS_BEFORE_TODAY * DAY_MS;
  const to = today + SPAN_DAYS_AFTER_TODAY * DAY_MS;
  return Date.parse(window.from) >= from && Date.parse(window.to) <= to
    ? { from: new Date(from).toISOString(), to: new Date(to).toISOString() }
    : window;
};

/** How long a person's blockouts are reused before they are read again. */
export const BLOCKED_TIMES_STALE_TIME_MS = 30 * 60 * 1000;

export type BlockedTimesByPerson = ReadonlyMap<string, readonly BlockedTime[]>;

/**
 * When each person is blocked out around the window, read behind everything on screen and kept
 * per person, so screens that share people never ask about them twice. `onProgress` gets what is
 * known so far; people missing from it have not been checked. A read that was held back goes on
 * where it stopped when it is tried again.
 */
export const readBlockedTimesByPerson = async (
  {
    queryClient,
    client,
    inQuietTurn,
    queryKey,
  }: {
    readonly queryClient: QueryClient;
    readonly client: Pick<ProductClient, "run">;
    readonly inQuietTurn: QuietReads["inQuietTurn"];
    /** Where one person's blockouts between two instants are kept. */
    readonly queryKey: (span: BlockedTimesWindow, personId: string) => QueryKey;
  },
  personIds: readonly string[],
  window: BlockedTimesWindow,
  {
    signal,
    onProgress,
  }: {
    readonly signal: AbortSignal;
    readonly onProgress?: (known: BlockedTimesByPerson) => void;
  }
): Promise<BlockedTimesByPerson> => {
  const span = sharedBlockedTimesSpan(window, Date.now());
  const known = new Map<string, readonly BlockedTime[]>();
  /** Takes in whoever is on hand, from any screen, and names the rest. */
  const stillUnknown = (): string[] =>
    personIds.filter((personId) => {
      const key = queryKey(span, personId);
      const blocked = queryClient.getQueryData<readonly BlockedTime[]>(key);
      if (
        blocked !== undefined &&
        isQueryFresh(queryClient, key, BLOCKED_TIMES_STALE_TIME_MS)
      ) {
        known.set(personId, blocked);
      }
      return !known.has(personId);
    });
  const readNext = async () => {
    // Another screen may have read some of them while this one waited.
    const batch = stillUnknown().slice(0, PEOPLE_BLOCKED_TIMES_BATCH_SIZE);
    if (batch.length === 0) {
      return;
    }
    const people = await queryClient.query(
      speculativeQuery({
        queryKey: [...queryKey(span, "batch"), ...batch],
        queryFn: async (context: QueryFunctionContext) =>
          await fetchBlockedTimes(context, client, batch, span),
        gcTime: 0,
        retry: false,
      })
    );
    for (const { personId, blocked } of people) {
      queryClient.setQueryData(queryKey(span, personId), blocked);
      known.set(personId, blocked);
    }
    if (!batch.every((personId) => known.has(personId))) {
      throw new Error("Blocked times left someone out.");
    }
  };
  const readRest = async (): Promise<void> => {
    const left = stillUnknown().length;
    if (known.size > 0) {
      onProgress?.(new Map(known));
    }
    if (left > 0) {
      await inQuietTurn(readNext, signal);
      await readRest();
    }
  };
  await readRest();
  return known;
};
