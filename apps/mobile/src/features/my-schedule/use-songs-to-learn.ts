import {
  itemsToLearn,
  mayHoldOtherServices,
  nextPlans,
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

/** The songs on the person's next few plans, once every plan has answered. */
export const useSongsToLearn = (
  entries: readonly ScheduledPlan[],
  orgTimeZone: string
) => {
  const context = useProductClient();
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
  const found = plans.map((plan, index) => ({
    ...plan,
    items: itemsToLearn(
      plan,
      reads[index]?.data ?? [],
      times[index]?.data ?? []
    ),
  }));
  return {
    isLoading,
    error:
      failure === undefined || failure.error === null
        ? null
        : failureMessage(failure.error),
    // A song belongs under its first day, so a list missing a plan would move rows as it loads.
    days: isLoading ? [] : songsToLearn(found, orgTimeZone),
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
