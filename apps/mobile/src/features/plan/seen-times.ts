/**
 * What this device last showed of each plan's times, so one that moved since then can be marked.
 * It is kept and forgotten as the songs in `seen-songs.ts` are.
 */
import {
  knowOwnTimeChange,
  seenTimesOf,
  withSeenTimes,
} from "@pcobooster/planning-center-models/seen-times";
import type {
  SeenTimePlans,
  SeenTimes,
} from "@pcobooster/planning-center-models/seen-times";
import type { PlanTime } from "@pcobooster/planning-center-models/types";
import { queryOptions } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";

export const seenTimesQuery = (scope: string) => {
  const queryKey = [scope, "plan.seenTimes"] as const;
  return queryOptions({
    queryKey,
    // Local data: a refetch returns what is already cached.
    queryFn: ({ client }): SeenTimePlans =>
      client.getQueryData<SeenTimePlans>(queryKey) ?? [],
    staleTime: Number.POSITIVE_INFINITY,
  });
};

/** Remembers a plan's times as `look` sees them, given what was known. */
export const rememberTimes = (
  cache: QueryClient,
  scope: string,
  planId: string,
  look: (known: SeenTimes | undefined) => SeenTimes | undefined
): void => {
  const { queryKey } = seenTimesQuery(scope);
  const plans = cache.getQueryData<SeenTimePlans>(queryKey) ?? [];
  const seen = look(seenTimesOf(plans, planId));
  const next = seen === undefined ? plans : withSeenTimes(plans, planId, seen);
  if (next !== plans) {
    cache.setQueryData(queryKey, next);
  }
};

/** Remembers an edit the person made themselves, so it isn't marked as news to them. */
export const rememberOwnTimeChange = (
  cache: QueryClient,
  scope: string,
  planId: string,
  before: readonly PlanTime[],
  after: readonly PlanTime[]
): void => {
  rememberTimes(
    cache,
    scope,
    planId,
    (known) => known && knowOwnTimeChange(known, before, after)
  );
};
