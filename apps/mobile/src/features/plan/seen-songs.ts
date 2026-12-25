/**
 * What this device last showed of each plan's songs, so a change since then can be marked. It
 * lives in the account-scoped query cache: signing out forgets it, and so does an app update or
 * a week away. A plan it doesn't know is never marked.
 */
import {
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

/** Remembers what was shown; `isOwn` marks nothing, for someone changing the plan themselves. */
export const rememberSongs = (
  cache: QueryClient,
  scope: string,
  shown: readonly ShownPlan[],
  today: string,
  isOwn = false
): void => {
  const { queryKey } = seenSongsQuery(scope);
  const known = cache.getQueryData<SeenPlans>(queryKey) ?? [];
  let next = known;
  for (const { planId, items } of shown) {
    const before = isOwn ? undefined : seenSongsOf(next, planId);
    next = withSeenSongs(next, planId, seeSongs(before, items, today));
  }
  if (next !== known) {
    cache.setQueryData(queryKey, next);
  }
};
