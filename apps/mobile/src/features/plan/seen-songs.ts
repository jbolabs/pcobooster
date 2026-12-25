/**
 * What this device last showed of each plan's songs, so a change since then can be marked. It
 * lives in the account-scoped query cache: signing out forgets it, and so does an app update or
 * a week away. A plan it doesn't know is never marked.
 */
import {
  knowOwnChange,
  seenSongsOf,
  seeSongs,
  withSeenSongs,
} from "@pcobooster/planning-center-models/seen-songs";
import type { SeenPlans } from "@pcobooster/planning-center-models/seen-songs";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { queryOptions } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";

export const seenSongsQuery = (scope: string) => {
  const queryKey = [scope, "plan.seenSongs"] as const;
  return queryOptions({
    queryKey,
    // Local data: a refetch returns what is already cached.
    queryFn: ({ client }): SeenPlans =>
      client.getQueryData<SeenPlans>(queryKey) ?? [],
    staleTime: Number.POSITIVE_INFINITY,
  });
};

export interface ShownPlan {
  readonly planId: string;
  readonly items: readonly PlanItem[];
}

/** Remembers what was shown. */
export const rememberSongs = (
  cache: QueryClient,
  scope: string,
  shown: readonly ShownPlan[],
  today: string
): void => {
  const { queryKey } = seenSongsQuery(scope);
  const known = cache.getQueryData<SeenPlans>(queryKey) ?? [];
  let next = known;
  for (const { planId, items } of shown) {
    next = withSeenSongs(
      next,
      planId,
      seeSongs(seenSongsOf(next, planId), items, today)
    );
  }
  if (next !== known) {
    cache.setQueryData(queryKey, next);
  }
};

/**
 * Remembers a change the person made themselves, so it isn't marked as news to them. A plan they
 * haven't looked at yet has nothing to compare with, and stays that way.
 */
export const rememberOwnChange = (
  cache: QueryClient,
  scope: string,
  planId: string,
  before: readonly PlanItem[],
  after: readonly PlanItem[]
): void => {
  const { queryKey } = seenSongsQuery(scope);
  const plans = cache.getQueryData<SeenPlans>(queryKey) ?? [];
  const known = seenSongsOf(plans, planId);
  if (known === undefined) {
    return;
  }
  const next = withSeenSongs(
    plans,
    planId,
    knowOwnChange(known, before, after)
  );
  if (next !== plans) {
    cache.setQueryData(queryKey, next);
  }
};
