/** The hours people on a lineup blocked out, read behind everything on screen. */
import { fetchBlockedTimes } from "@pcobooster/client/blocked-times";
import type { BlockedTimesWindow } from "@pcobooster/client/blocked-times";
import { createQuietReads, inTurn } from "@pcobooster/client/quiet-reads";
import { PEOPLE_BLOCKED_TIMES_BATCH_SIZE } from "@pcobooster/contracts/people";
import type { BlockedTime } from "@pcobooster/planning-center-models/blocked-times";
import { chunkPersonIds } from "@pcobooster/planning-center-models/candidate-list";
import { queryOptions } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";

import type { ProductClientContextValue } from "../../app-shell/queries";

const BLOCKED_TIMES_STALE_MS = 5 * 60 * 1000;

export const blockedTimesKeys = {
  /** Every batch read, whichever screen asked. */
  batches: (scope: string) => [scope, "people.blockedTimes"] as const,
  rosters: (scope: string) => [scope, "plan.rosterBlockouts"] as const,
};

/** The hours each person blocked out around one plan. */
export const rosterBlockouts = (
  { client, scheduler, scope }: ProductClientContextValue,
  cache: QueryClient,
  {
    planId,
    personIds,
    window,
  }: {
    readonly planId: string;
    readonly personIds: readonly string[];
    readonly window: BlockedTimesWindow | null;
  }
) =>
  queryOptions({
    queryKey: [
      ...blockedTimesKeys.rosters(scope),
      planId,
      window,
      personIds,
    ] as const,
    queryFn: async ({
      signal,
    }): Promise<ReadonlyMap<string, readonly BlockedTime[]>> => {
      if (window === null) {
        return new Map();
      }
      const { readQuietly } = createQuietReads(scheduler);
      const batches = await inTurn(
        chunkPersonIds(personIds, PEOPLE_BLOCKED_TIMES_BATCH_SIZE),
        async (batch) =>
          await readQuietly(
            cache,
            {
              queryKey: [
                ...blockedTimesKeys.batches(scope),
                window.from,
                window.to,
                ...batch,
              ],
              queryFn: async (context) => ({
                people: await fetchBlockedTimes(context, client, batch, window),
                deferredPersonIds: [],
              }),
              staleTime: BLOCKED_TIMES_STALE_MS,
            },
            signal
          )
      );
      return new Map(
        batches.flatMap(({ people }) =>
          people.map(({ personId, blocked }) => [personId, blocked] as const)
        )
      );
    },
  });
