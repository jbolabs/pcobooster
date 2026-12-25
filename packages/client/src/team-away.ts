import type { BlockedTimesWindow } from "@pcobooster/client/blocked-times";
import { orNoAccess } from "@pcobooster/client/quiet-reads";
import type { PeopleDashboardRoster } from "@pcobooster/contracts/http/people-schemas";
import {
  blockedTimesWindow,
  meetingTimes,
  peopleAway,
} from "@pcobooster/planning-center-models/blocked-times";
import type {
  BlockedTime,
  TimeAway,
} from "@pcobooster/planning-center-models/blocked-times";
import { findRosterConflicts } from "@pcobooster/planning-center-models/roster-conflicts";
import type { RosterConflict } from "@pcobooster/planning-center-models/roster-conflicts";
import type {
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

/** One plan of several side by side. */
export interface PlanWeek {
  readonly plan: { readonly id: string };
  /** The plan's sort instant as an ISO string. */
  readonly dateKey: string;
  /** Undefined until its positions load. */
  readonly groups: TeamPositionGroup[] | undefined;
}

export interface AwayMember {
  readonly person: PeopleDashboardRoster["people"][number];
  readonly away: TimeAway;
}

export interface TeamAway {
  /** Everyone on the team, scheduled or not. */
  readonly members: readonly AwayMember["person"][];
  /** Who is away, by plan id. */
  readonly byPlanId: ReadonlyMap<string, readonly AwayMember[]>;
  readonly blockedByPersonId: ReadonlyMap<string, readonly BlockedTime[]>;
  readonly timesByPlanId: ReadonlyMap<string, readonly PlanTime[]>;
}

/** Each app's own cached reads. */
export interface TeamAwayReads {
  readonly roster: () => Promise<PeopleDashboardRoster>;
  readonly times: (planIds: readonly string[]) => Promise<PlanTime[][]>;
  readonly blockedTimes: (
    personIds: readonly string[],
    window: BlockedTimesWindow
  ) => Promise<ReadonlyMap<string, readonly BlockedTime[]>>;
}

/**
 * Who on a team is blocked out each week, scheduled or not; null for people who can't see it.
 * One read of each member's blockouts covers every week.
 */
export const readTeamAway = async (
  {
    teamId,
    weeks,
    orgTimeZone,
  }: {
    readonly teamId: string;
    readonly weeks: readonly Pick<PlanWeek, "dateKey" | "plan">[];
    readonly orgTimeZone: string;
  },
  reads: TeamAwayReads
): Promise<TeamAway | null> => {
  const roster = await orNoAccess(reads.roster());
  const team = roster?.teams.find(({ id }) => id === teamId);
  if (roster === undefined || team === undefined) {
    return null;
  }
  const planTimes = await reads.times(weeks.map(({ plan }) => plan.id));
  const plans = weeks.map(({ plan, dateKey }, index) => ({
    planId: plan.id,
    planDate: new Date(dateKey),
    times: planTimes[index] ?? [],
  }));
  const window = blockedTimesWindow(plans);
  if (window === null) {
    return null;
  }
  const memberIds = new Set(team.personIds);
  const members = roster.people.filter(({ id }) => memberIds.has(id));
  const blocked = await orNoAccess(
    reads.blockedTimes(
      members.map(({ id }) => id),
      window
    )
  );
  if (blocked === undefined) {
    return null;
  }
  return {
    members,
    byPlanId: new Map(
      plans.map(({ planId, planDate, times }) => [
        planId,
        peopleAway(members, blocked, {
          meetings: meetingTimes(times, planDate, orgTimeZone),
          planDate,
          orgTimeZone,
        }),
      ])
    ),
    blockedByPersonId: blocked,
    timesByPlanId: new Map(plans.map(({ planId, times }) => [planId, times])),
  };
};

const NO_CONFLICTS: ReadonlyMap<string, RosterConflict> = new Map();

/** Members scheduled on a week's plan who are away for their own times there, by person id. */
export const weekConflicts = (
  away: TeamAway | null | undefined,
  { plan, dateKey, groups }: PlanWeek,
  orgTimeZone: string
): ReadonlyMap<string, RosterConflict> => {
  const times = away?.timesByPlanId.get(plan.id);
  return away === null || away === undefined || times === undefined
    ? NO_CONFLICTS
    : findRosterConflicts(
        {
          groups: groups ?? [],
          times,
          planDate: new Date(dateKey),
          orgTimeZone,
        },
        { blockedByPersonId: away.blockedByPersonId, otherPlans: [] }
      );
};
