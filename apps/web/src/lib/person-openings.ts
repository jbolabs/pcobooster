import type { TeamPositions } from "@pcobooster/contracts/http/people-schemas";
import {
  meetingTimes,
  timeAway,
} from "@pcobooster/planning-center-models/blocked-times";
import {
  blockoutZone,
  isAllDay,
} from "@pcobooster/planning-center-models/blockouts";
import { plansTheyCanServe } from "@pcobooster/planning-center-models/new-volunteers";
import type { DaysOff } from "@pcobooster/planning-center-models/new-volunteers";
import {
  openSlotCount,
  usesRoster,
} from "@pcobooster/planning-center-models/open-seats";
import type {
  Blockout,
  PlanTime,
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

/** The ids of the positions someone is on the roster for. */
export const positionIdsOf = (
  positions: TeamPositions["positions"],
  personId: string
): string[] =>
  positions.flatMap(({ id, people }) =>
    people.some((person) => person.personId === personId) ? [id] : []
  );

const needsSomeone = (position: TeamPosition): boolean =>
  openSlotCount(position) > 0 || (position.declinedPeople ?? []).length > 0;

/** The open positions on one plan they could take; none once they are on that plan. */
export const openingsFor = (
  groups: readonly TeamPositionGroup[],
  personId: string,
  positionIds: ReadonlySet<string>
): TeamPosition[] => {
  const positions = groups.flatMap((group) => group.positions);
  const isOnPlan = positions.some((position) =>
    (position.filledPeople ?? []).some((person) => person.personId === personId)
  );
  return isOnPlan
    ? []
    : positions.filter(
        (position) =>
          positionIds.has(position.id) &&
          usesRoster(position) &&
          needsSomeone(position)
      );
};

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The plans ahead they may be free for, soonest first. A day blocked out whole rules a plan out
 * by its date alone. Any other blockout near a plan depends on when it meets, so those plans
 * need their times read before they are offered.
 */
export const plansTheyMayServe = <
  Plan extends { readonly sortDate?: Date | undefined },
>(
  plans: readonly Plan[],
  { blockouts, declinedDays }: DaysOff,
  now: Date,
  orgTimeZone: string
): { plan: Plan & { sortDate: Date }; needsTimes: boolean }[] => {
  const wholeDays = blockouts.filter((blockout) =>
    isAllDay(blockout, blockoutZone(blockout, orgTimeZone))
  );
  return plansTheyCanServe(
    plans,
    { blockouts: wholeDays, declinedDays },
    now,
    orgTimeZone
  ).map((plan) => ({
    plan,
    // A plan's date is its first service's. Any later ones are within a week of it.
    needsTimes: blockouts.some(
      ({ startsAt, endsAt }) =>
        startsAt.getTime() < plan.sortDate.getTime() + 7 * DAY_MS &&
        endsAt.getTime() > plan.sortDate.getTime() - DAY_MS
    ),
  }));
};

/** Whether a blockout touches one of the plan's meetings, by the rule Assign uses. */
export const isAwayFor = (
  planDate: Date,
  times: readonly PlanTime[],
  blockouts: readonly Blockout[],
  orgTimeZone: string
): boolean =>
  timeAway(
    blockouts.map((blockout) => ({
      ...blockout,
      timeZone: blockout.timeZone ?? null,
    })),
    {
      meetings: meetingTimes(times, planDate, orgTimeZone),
      planDate,
      orgTimeZone,
    }
  ) !== null;
