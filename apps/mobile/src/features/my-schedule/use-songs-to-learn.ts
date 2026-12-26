import {
  itemsToLearn,
  mayHoldOtherServices,
  nextPlans,
  removedToLearn,
  songsToLearn,
} from "@pcobooster/planning-center-models/songs-to-learn";
import type {
  ScheduledPlan,
  SongToLearn,
} from "@pcobooster/planning-center-models/songs-to-learn";

import { failureMessage, useProductClient } from "../../app-shell/queries";
import { useVisibleQueries } from "../../app-shell/visible-queries";
import { planReads } from "../plan/reads";
import type { PlanIds } from "../plan/reads";
import { useCompareSongs } from "../plan/use-seen-songs";

/** The songs on the person's next few plans, once every plan has answered. */
export const useSongsToLearn = (
  entries: readonly ScheduledPlan[],
  orgTimeZone: string
) => {
  const context = useProductClient();
  const compareSongs = useCompareSongs();
  const plans = nextPlans(entries);
  const reads = useVisibleQueries({
    queries: plans.map((plan) => planReads.items(context, plan)),
  });
  const times = useVisibleQueries({
    queries: plans.map((plan, index) => ({
      ...planReads.times(context, plan),
      enabled: mayHoldOtherServices(plan, reads[index]?.data ?? []),
    })),
  });
  // Without a plan's times, all its songs are listed.
  const isLoading =
    reads.some(({ data, isError }) => data === undefined && !isError) ||
    times.some((read) => read.isLoading);
  const failed = reads.filter(
    ({ data, isError }) => data === undefined && isError
  );
  const [failure] = failed;
  const found = plans.map((plan, index) => {
    const allItems = reads[index]?.data;
    const planTimes = times[index]?.data ?? [];
    const seen = compareSongs(plan.planId, allItems);
    return {
      ...plan,
      /** The whole plan, null until it is read; `items` are the ones this person needs. */
      allItems: allItems ?? null,
      seen,
      items: itemsToLearn(plan, allItems ?? [], planTimes),
      removed: removedToLearn(plan, allItems ?? [], planTimes, seen),
    };
  });
  return {
    isLoading,
    error:
      failure === undefined || failure.error === null
        ? null
        : failureMessage(failure.error),
    // A song belongs under its first day, so a list missing a plan would move rows as it loads.
    days: isLoading ? [] : songsToLearn(found, orgTimeZone),
    plans: found,
    /** Every plan the person is on, which say what teams they are on now. */
    aheadPlanIds: new Set(entries.map(({ planId }) => planId)),
    /** The first plan that needs the song, so it opens among that plan's set. */
    planOf: ({ songId }: SongToLearn): PlanIds | undefined =>
      found.find(({ items }) => items.some(({ song }) => song?.id === songId)),
    retry: () => {
      for (const read of failed) {
        void read.refetch();
      }
    },
    refresh: async () => {
      await Promise.all(reads.map(async (read) => await read.refetch()));
    },
  };
};

export type SongsToLearnModel = ReturnType<typeof useSongsToLearn>;
