import { PAST_ROSTER_STALE_TIME_MS } from "@pcobooster/client/usual-staffing";
import { withPosition } from "@pcobooster/planning-center-models/add-position";
import {
  addCalendarDaysToDayKey,
  formatCalendarDayInTimeZone,
  orgCalendarDaysBetween,
} from "@pcobooster/planning-center-models/calendar";
import type { EarlierPerson } from "@pcobooster/planning-center-models/lineup-suggestions";
import { earlierTeamSeats } from "@pcobooster/planning-center-models/open-seats";
import {
  ROTATION_REACH_WEEKS,
  rotationSource,
  ROTATIONS,
} from "@pcobooster/planning-center-models/rotation";
import type { Rotation } from "@pcobooster/planning-center-models/rotation";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { useQueries } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { Schema } from "effect";
import { useMemo } from "react";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePastPlans } from "@/hooks/use-plan-sources";
import { usePlanControls } from "@/hooks/use-planning-center-access";
import { createTeamPositionsQueryOptions } from "@/hooks/use-team-positions";
import type { ReviewWeek, WeekPlan } from "@/hooks/use-weeks";
import { currentDate } from "@/lib/clock";
import { createSavedAnswerCache } from "@/lib/saved-answer-cache";

const savedRotation = createSavedAnswerCache(
  "weeks-rotation-v1",
  Schema.Literals(ROTATIONS)
);

/** The rotation last used for a service type; a month of weeks until one is chosen. */
export const readRotation = (serviceTypeId: string): Rotation =>
  savedRotation.read(serviceTypeId)?.data ?? "4";

export const rememberRotation = (
  serviceTypeId: string,
  rotation: Rotation
): void => {
  savedRotation.write(serviceTypeId, rotation);
};

/** Bringing earlier teams back over the coming weeks, taking turns. */
export interface WeeksRepeat {
  /** The weeks as they were when it was asked for, so cells stay put while people are added. */
  weeks: readonly WeekPlan[];
  rotation: Rotation;
  /** The only team to bring back; every team when null. */
  teamId: string | null;
}

const NO_WEEKS: readonly WeekPlan[] = [];
const DAYS_IN_WEEK = 7;

const combineRosters = (results: UseQueryResult<TeamPositionGroup[]>[]) => ({
  rosters: results.map(({ data }) => data),
  isPending: results.some(({ isPending }) => isPending),
  failed: results.filter(({ isError }) => isError),
});

const hasPeople = ({ positions }: TeamPositionGroup): boolean =>
  positions.some(({ filledPeople = [] }) => filledPeople.length > 0);

/** Each week's seats to give back, and who had them when that team last had its turn. */
export const useWeeksRepeat = (
  serviceTypeId: string,
  repeat: WeeksRepeat | null
) => {
  const orgTimeZone = useOrganizationTimeZone();
  const { canScheduleTeam } = usePlanControls(serviceTypeId);
  const weeks = repeat?.weeks ?? NO_WEEKS;
  const [first] = weeks;
  const dayOf = (dateKey: string) =>
    formatCalendarDayInTimeZone(new Date(dateKey), orgTimeZone);
  // Turns between now and the first week haven't happened, so it looks back past them too.
  const reachWeeks =
    ROTATION_REACH_WEEKS +
    (first === undefined
      ? 0
      : Math.floor(
          orgCalendarDaysBetween(
            currentDate(),
            new Date(first.dateKey),
            orgTimeZone
          ) / DAYS_IN_WEEK
        ));
  const { history, pastPlans } = usePastPlans(
    serviceTypeId,
    first === undefined
      ? null
      : addCalendarDaysToDayKey(
          dayOf(first.dateKey),
          -reachWeeks * DAYS_IN_WEEK
        )
  );
  const sources =
    repeat === null || pastPlans === undefined
      ? []
      : weeks.flatMap(({ plan, dateKey }) => {
          const source = rotationSource(
            { plan, day: dayOf(dateKey) },
            pastPlans,
            repeat.rotation,
            reachWeeks
          );
          return source === null ? [] : [{ planId: plan.id, source }];
        });
  const { rosters, isPending, failed } = useQueries({
    queries: sources.map(({ source: { plan } }) => ({
      ...createTeamPositionsQueryOptions(
        serviceTypeId,
        plan.id,
        plan.seriesId ?? null
      ),
      staleTime: PAST_ROSTER_STALE_TIME_MS,
    })),
    combine: combineRosters,
  });
  const sourcePlanIds = sources.map(({ planId }) => planId).join(",");
  const teamId = repeat?.teamId ?? null;
  const isLoading = repeat !== null && (pastPlans === undefined || isPending);

  const { reviewWeeks, earlierTeam, teams } = useMemo(() => {
    const people = new Map<string, EarlierPerson>();
    const teamNames = new Map<string, string>();
    const seated: ReviewWeek[] = [];
    if (!isLoading) {
      const planIds = sourcePlanIds.split(",");
      for (const { plan, dateKey, groups = [] } of weeks) {
        const roster = rosters[planIds.indexOf(plan.id)] ?? [];
        for (const group of roster) {
          if (hasPeople(group) && canScheduleTeam(group.teamId)) {
            teamNames.set(group.teamId, group.teamName);
          }
        }
        const seats = earlierTeamSeats(plan.id, roster, groups).filter(
          ({ seat }) =>
            teamId === null
              ? canScheduleTeam(seat.teamId)
              : seat.teamId === teamId
        );
        for (const { seat, person } of seats) {
          if (person !== null) {
            people.set(seat.key, person);
          }
        }
        if (seats.length > 0) {
          seated.push({
            planId: plan.id,
            dateKey,
            seats: seats.map(({ seat }) => seat),
          });
        }
      }
    }
    return {
      reviewWeeks: seated,
      earlierTeam: people,
      teams: [...teamNames]
        .map(([id, name]) => ({ id, name }))
        .toSorted((a, b) => a.name.localeCompare(b.name)),
    };
  }, [canScheduleTeam, isLoading, rosters, sourcePlanIds, teamId, weeks]);

  const error = history.error ?? failed[0]?.error ?? null;
  return {
    reviewWeeks,
    earlierTeam,
    teams,
    /** Read, and nobody from those teams is missing from the coming weeks. */
    isEmpty: !isLoading && error === null && reviewWeeks.length === 0,
    error,
    isRetrying:
      history.isFetching || failed.some(({ isFetching }) => isFetching),
    retry: () => {
      if (history.isError) {
        void history.refetch();
      }
      for (const query of failed) {
        void query.refetch();
      }
    },
  };
};

/** Seats can be on positions a week doesn't have yet, so those show while they are reviewed. */
export const withReviewedSeats = (
  weeks: readonly WeekPlan[],
  reviewWeeks: readonly ReviewWeek[]
): WeekPlan[] =>
  weeks.map((week) => {
    let { groups } = week;
    const seats =
      reviewWeeks.find(({ planId }) => planId === week.plan.id)?.seats ?? [];
    for (const { teamId, teamName, positionId, positionName } of seats) {
      groups &&= withPosition(
        groups,
        {
          id: positionId,
          name: positionName,
          teamId,
          teamName,
          source: "team_position",
          neededCount: 0,
        },
        teamName
      );
    }
    return { ...week, groups };
  });
