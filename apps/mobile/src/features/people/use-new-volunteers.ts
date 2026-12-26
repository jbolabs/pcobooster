import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { computeNewVolunteers } from "@pcobooster/planning-center-models/new-volunteers";
import type { NewVolunteer as NewVolunteerOf } from "@pcobooster/planning-center-models/new-volunteers";
import {
  nextOpenPlan,
  plansTheyMayServe,
  plansUntilFree,
} from "@pcobooster/planning-center-models/person-availability";
import { useMemo } from "react";

import { useProductClient } from "../../app-shell/queries";
import {
  useVisibleQueries,
  useVisibleQuery,
} from "../../app-shell/visible-queries";
import { useClock, useOrgTimeZone } from "../../lib/environment";
import { planReads } from "../plan/reads";
import { peopleReads } from "./reads";
import type { DashboardPerson, RosterTeam } from "./types";

export type NewVolunteer = NewVolunteerOf<DashboardPerson>;

const NO_TEAMS: readonly RosterTeam[] = [];
const NO_VOLUNTEERS: readonly NewVolunteer[] = [];

/** New people on these teams; empty until every team's positions have answered. */
export const useNewVolunteers = ({
  teams,
  members,
  todayKey,
  isActive,
  isListed,
  isLoadingMembers,
}: {
  /** Null for every team. */
  teams: readonly RosterTeam[] | null;
  members: readonly DashboardPerson[] | undefined;
  todayKey: string;
  isActive: boolean;
  /** The view on screen shows them. */
  isListed: boolean;
  /** Positions wait behind the schedules on screen. */
  isLoadingMembers: boolean;
}): readonly NewVolunteer[] => {
  const context = useProductClient();
  const scopeTeams = teams ?? NO_TEAMS;
  const queries = useVisibleQueries({
    queries: scopeTeams.map(({ id }) => ({
      ...peopleReads.teamPositions(context, id),
      enabled: isListed && !isLoadingMembers,
    })),
    subscribed: isActive,
  });
  return useMemo(() => {
    const loaded = scopeTeams.flatMap((team, index) => {
      const data = queries[index]?.data;
      return data === undefined ? [] : [{ team, positions: data.positions }];
    });
    // A team still loading could hold someone's earlier position.
    return members === undefined || loaded.length < scopeTeams.length
      ? NO_VOLUNTEERS
      : computeNewVolunteers(loaded, members, todayKey);
  }, [members, queries, scopeTeams, todayKey]);
};

/**
 * The soonest plan of a service type in the next 30 days that someone could still serve: null
 * without one, undefined until it is known.
 */
export const useNextOpenPlan = (
  { id: personId, rhythm }: DashboardPerson,
  serviceTypeId: string
) => {
  const context = useProductClient();
  const zone = useOrgTimeZone();
  const now = useClock().now();
  const { data: blockouts } = useVisibleQuery(
    peopleReads.blockouts(context, personId)
  );
  const { data: plans } = useVisibleQuery(
    peopleReads.planWindow(
      context,
      serviceTypeId,
      formatCalendarDayInTimeZone(now, zone)
    )
  );
  const possible =
    plans === undefined || blockouts === undefined
      ? null
      : plansUntilFree(
          plansTheyMayServe(
            plans,
            { blockouts, declinedDays: rhythm.declinedAhead },
            now,
            zone
          )
        );
  const times = useVisibleQueries({
    queries: (possible ?? []).map(({ plan, needsTimes }) => ({
      ...planReads.times(context, { serviceTypeId, planId: plan.id }),
      enabled: needsTimes,
    })),
  });
  return possible === null || blockouts === undefined
    ? undefined
    : nextOpenPlan(
        possible.map((entry, index) => ({
          ...entry,
          times: times[index]?.data,
        })),
        blockouts,
        zone
      );
};
