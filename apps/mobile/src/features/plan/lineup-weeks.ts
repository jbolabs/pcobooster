import { openRosterSeats } from "@pcobooster/planning-center-models/open-seats";
import type { OpenRosterSeat } from "@pcobooster/planning-center-models/open-seats";
import type {
  Plan,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { foldUsuallyOpen } from "@pcobooster/planning-center-models/usual-staffing";
import type { UsualPosition } from "@pcobooster/planning-center-models/usual-staffing";
import type { PlanSeats } from "@pcobooster/planning-center-models/weeks-lineup";
import type { QueryClient } from "@tanstack/react-query";

import { loadScoredCandidates } from "../assign/scored-candidates";
import { planReads } from "./reads";
import type { PlanIds, PlanReadContext } from "./reads";

/** As many plans as the web's Weeks page fills together. */
export const WEEKS_FILLED = 6;

/** A plan being filled, with its open seats as they were when the sheet opened. */
export interface LineupWeek {
  ids: PlanIds;
  date: Date;
  groups: readonly TeamPositionGroup[];
  seats: readonly OpenRosterSeat[];
}

/** The next plans with a date, soonest first, starting with one at `from`. */
export const nextPlans = (
  plans: readonly Plan[],
  from: Date
): { readonly plan: Plan; readonly date: Date }[] =>
  plans
    .flatMap((plan) =>
      plan.sortDate === undefined || plan.sortDate < from
        ? []
        : [{ plan, date: plan.sortDate }]
    )
    .toSorted((a, b) => a.date.getTime() - b.date.getTime())
    .slice(0, WEEKS_FILLED);

/**
 * This plan and the service type's next ones, leaving out any with nothing open. Spots a church
 * usually leaves open are not filled.
 */
export const loadLineupWeeks = async (
  context: PlanReadContext,
  cache: QueryClient,
  { serviceTypeId }: PlanIds,
  from: Date,
  usual?: readonly UsualPosition[] | null
): Promise<LineupWeek[]> => {
  const plans = await cache.query(planReads.plans(context, serviceTypeId));
  const upcoming = nextPlans(plans, from).map(({ plan, date }) => ({
    ids: {
      serviceTypeId,
      planId: plan.id,
      seriesId: plan.seriesId ?? undefined,
    },
    date,
  }));
  const weeks = await Promise.all(
    upcoming.map(async ({ ids, date }) => {
      const groups = await cache.query(planReads.groups(context, ids));
      return {
        ids,
        date,
        groups,
        seats: openRosterSeats(ids.planId, foldUsuallyOpen(groups, usual)),
      };
    })
  );
  return weeks.filter(({ seats }) => seats.length > 0);
};

/**
 * Everyone who could take each week's seats. The first week goes alone, so the people it checks
 * come from the server's cache for the rest, which load together. The first and last weeks'
 * history covers every week between them.
 */
export const loadWeeksCandidates = async (
  context: PlanReadContext,
  cache: QueryClient,
  weeks: readonly LineupWeek[]
): Promise<PlanSeats[]> => {
  const [first, ...later] = weeks;
  if (first === undefined) {
    return [];
  }
  const historyDates = [
    ...new Set(
      [first, weeks.at(-1) ?? first].map(({ date }) => date.toISOString())
    ),
  ];
  const loadWeek = async ({
    ids,
    date,
    seats,
  }: LineupWeek): Promise<PlanSeats> => {
    const people = await loadScoredCandidates(
      context,
      cache,
      seats.map(({ teamId, positionId, timePreferenceOptionId }) => ({
        serviceTypeId: ids.serviceTypeId,
        planId: ids.planId,
        teamId,
        positionId,
        date: date.toISOString(),
        timePreferenceOptionId,
      })),
      historyDates
    );
    return {
      planId: ids.planId,
      date,
      seats: seats.map((seat, index) => ({
        ...seat,
        people: people[index] ?? [],
        slotTimePreferenceOptionId: seat.timePreferenceOptionId,
      })),
    };
  };
  const firstPlan = await loadWeek(first);
  return [firstPlan, ...(await Promise.all(later.map(loadWeek)))];
};

/** "also on Keys, Alto", or nothing for someone with no other position that day. */
export const alsoOnNote = (positions: readonly string[]): string | undefined =>
  positions.length === 0 ? undefined : `also on ${positions.join(", ")}`;
