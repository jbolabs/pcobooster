import { findDateChanges } from "@pcobooster/planning-center-models/date-changes";
import type { DateChange } from "@pcobooster/planning-center-models/date-changes";
import { weeksChoices } from "@pcobooster/planning-center-models/weeks-lineup";
import type { QueryClient } from "@tanstack/react-query";

import { loadWeeksCandidates, nextPlans } from "./lineup-weeks";
import type { LineupWeek } from "./lineup-weeks";
import { planReads } from "./reads";
import type { PlanIds, PlanReadContext } from "./reads";
import { filledSeat } from "./replaceable-spot";
import type { FilledSpot } from "./replaceable-spot";

/** Another date someone could have, and the plan it is on. */
export interface DateChoice extends Pick<PlanIds, "planId" | "seriesId"> {
  date: Date;
  change: DateChange;
}

/**
 * The dates someone could have instead of this one in the coming weeks, soonest first, all ones
 * they are free on: from people free on this date, or where the position is open.
 */
export const loadDateChoices = async (
  context: PlanReadContext,
  cache: QueryClient,
  ids: PlanIds,
  { date, position, teamName }: FilledSpot,
  personId: string,
  { now, timeZone }: { now: Date; timeZone: string }
): Promise<DateChoice[]> => {
  const { serviceTypeId } = ids;
  const free = async (weeks: readonly LineupWeek[]) => {
    const choices = weeksChoices(
      await loadWeeksCandidates(context, cache, weeks),
      new Map(),
      timeZone
    );
    return (seatKey: string) =>
      new Set(choices.get(seatKey)?.map(({ id }) => id));
  };
  const seat = filledSeat(ids.planId, position, teamName);
  const [upcoming, own, freeHere] = await Promise.all([
    cache.query(planReads.plans(context, serviceTypeId)),
    cache.query(planReads.groups(context, ids)),
    free([{ ids, date, groups: [], seats: [seat] }]),
  ]);
  const others = nextPlans(upcoming, now).filter(
    ({ plan }) => plan.id !== ids.planId
  );
  const weeks = await Promise.all(
    others.map(async ({ plan, date: planDate }) => {
      const planIds = {
        serviceTypeId,
        planId: plan.id,
        seriesId: plan.seriesId ?? undefined,
      };
      return {
        ids: planIds,
        date: planDate,
        groups: await cache.query(planReads.groups(context, planIds)),
      };
    })
  );
  const changes = findDateChanges({
    planId: ids.planId,
    position,
    personId,
    freeIds: freeHere(seat.key),
    plans: [{ ids, date, groups: own }, ...weeks].map((week) => ({
      planId: week.ids.planId,
      dateKey: week.date.toISOString(),
      groups: week.groups,
    })),
  });
  const choices = weeks.flatMap((week) => {
    const onPlan = changes.filter(({ planId }) => planId === week.ids.planId);
    const [first] = onPlan;
    return first === undefined
      ? []
      : [
          {
            ...week,
            changes: onPlan,
            seats: [filledSeat(week.ids.planId, first.position, teamName)],
          },
        ];
  });
  const freeThen = await free(choices);
  return choices.flatMap(({ ids: planIds, date: planDate, ...choice }) =>
    choice.seats.some(({ key }) => freeThen(key).has(personId))
      ? choice.changes.map((change) => ({
          planId: planIds.planId,
          seriesId: planIds.seriesId,
          date: planDate,
          change,
        }))
      : []
  );
};
