import { openRosterSeats } from "@pcobooster/planning-center-models/open-seats";
import type { OpenRosterSeat } from "@pcobooster/planning-center-models/open-seats";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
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

/** This plan and the service type's next ones, leaving out any with nothing open. */
export const loadLineupWeeks = async (
  context: PlanReadContext,
  cache: QueryClient,
  { serviceTypeId }: PlanIds,
  from: Date
): Promise<LineupWeek[]> => {
  const plans = await cache.query(planReads.plans(context, serviceTypeId));
  const upcoming = plans
    .flatMap(({ id, seriesId, sortDate }) =>
      sortDate === undefined || sortDate < from
        ? []
        : [
            {
              ids: {
                serviceTypeId,
                planId: id,
                seriesId: seriesId ?? undefined,
              },
              date: sortDate,
            },
          ]
    )
    .toSorted((a, b) => a.date.getTime() - b.date.getTime())
    .slice(0, WEEKS_FILLED);
  const weeks = await Promise.all(
    upcoming.map(async ({ ids, date }) => {
      const groups = await cache.query(planReads.groups(context, ids));
      return { ids, date, groups, seats: openRosterSeats(ids.planId, groups) };
    })
  );
  return weeks.filter(({ seats }) => seats.length > 0);
};

/**
 * Everyone who could take each week's seats. One plan after another, so people already checked
 * for one week come from the cache for the next. The first and last weeks' history covers every
 * week between them.
 */
export const loadWeeksCandidates = async (
  context: PlanReadContext,
  cache: QueryClient,
  weeks: readonly LineupWeek[],
  historyDates: readonly string[] = [
    ...new Set(
      [weeks.at(0), weeks.at(-1)].flatMap((week) =>
        week === undefined ? [] : [week.date.toISOString()]
      )
    ),
  ]
): Promise<PlanSeats[]> => {
  const [week, ...later] = weeks;
  if (week === undefined) {
    return [];
  }
  const { ids, date, seats } = week;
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
  return [
    {
      planId: ids.planId,
      date,
      seats: seats.map(({ key, teamId, timePreferenceOptionId }, index) => ({
        key,
        teamId,
        people: people[index] ?? [],
        slotTimePreferenceOptionId: timePreferenceOptionId,
      })),
    },
    ...(await loadWeeksCandidates(context, cache, later, historyDates)),
  ];
};
