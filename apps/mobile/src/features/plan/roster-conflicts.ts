/** What may keep people on a lineup from coming, read behind everything on screen. */
import { fetchBlockedTimes } from "@pcobooster/client/blocked-times";
import type { BlockedTimesWindow } from "@pcobooster/client/blocked-times";
import { createQuietReads, inTurn } from "@pcobooster/client/quiet-reads";
import { readSameTimePlans } from "@pcobooster/client/same-time-plans";
import { PEOPLE_BLOCKED_TIMES_BATCH_SIZE } from "@pcobooster/contracts/people";
import type { BlockedTime } from "@pcobooster/planning-center-models/blocked-times";
import { chunkPersonIds } from "@pcobooster/planning-center-models/candidate-list";
import type { OtherPlanRoster } from "@pcobooster/planning-center-models/roster-conflicts";
import type { PlanTime } from "@pcobooster/planning-center-models/types";
import { queryOptions } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";

import type { ProductClientContextValue } from "../../app-shell/queries";
import { planReads } from "./reads";

const BLOCKED_TIMES_STALE_MS = 5 * 60 * 1000;

export const blockedTimesKeys = {
  /** Every batch read, whichever screen asked. */
  batches: (scope: string) => [scope, "people.blockedTimes"] as const,
  rosters: (scope: string) => [scope, "plan.rosterBlockouts"] as const,
  /** Who is away from each team across several plans. */
  teams: (scope: string) => [scope, "weeks.teamAway"] as const,
};

/** When each person is blocked out in the window, read behind everything on screen. */
export const readBlockedTimes = async (
  { client, scheduler, scope }: ProductClientContextValue,
  cache: QueryClient,
  personIds: readonly string[],
  window: BlockedTimesWindow,
  signal: AbortSignal
): Promise<ReadonlyMap<string, readonly BlockedTime[]>> => {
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
};

/** The hours each person blocked out around one plan. */
export const rosterBlockouts = (
  context: ProductClientContextValue,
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
      ...blockedTimesKeys.rosters(context.scope),
      planId,
      window,
      personIds,
    ] as const,
    queryFn: async ({
      signal,
    }): Promise<ReadonlyMap<string, readonly BlockedTime[]>> =>
      window === null
        ? new Map<string, readonly BlockedTime[]>()
        : await readBlockedTimes(context, cache, personIds, window, signal),
  });

/** Rosters of the plans, in any service type, that start when this one does. */
export const sameTimePlans = (
  context: ProductClientContextValue,
  cache: QueryClient,
  plan: {
    readonly planId: string;
    readonly planDate: Date;
    readonly times: readonly PlanTime[];
    readonly orgTimeZone: string;
  }
) =>
  queryOptions({
    queryKey: [
      context.scope,
      "plan.sameTimePlans",
      plan.planId,
      plan.times.map(
        ({ id, timeType, startsAt }) =>
          `${id}:${timeType}:${startsAt.toISOString()}`
      ),
    ] as const,
    queryFn: async ({ signal }): Promise<OtherPlanRoster[]> => {
      const { readQuietly } = createQuietReads(context.scheduler);
      return await readSameTimePlans(plan, {
        serviceTypes: async () =>
          await readQuietly(cache, planReads.serviceTypes(context), signal),
        plans: async (serviceTypeId) =>
          await readQuietly(
            cache,
            planReads.plans(context, serviceTypeId),
            signal
          ),
        times: async (serviceTypeId, planId) =>
          await readQuietly(
            cache,
            planReads.times(context, { serviceTypeId, planId }),
            signal
          ),
        groups: async (serviceTypeId, { id, seriesId }) =>
          await readQuietly(
            cache,
            planReads.groups(context, {
              serviceTypeId,
              planId: id,
              seriesId: seriesId ?? undefined,
            }),
            signal
          ),
      });
    },
  });
