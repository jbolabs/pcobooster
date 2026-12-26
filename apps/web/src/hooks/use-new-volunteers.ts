import { callForQuery } from "@pcobooster/client/query";
import type {
  PeopleDashboardPerson,
  PeopleDashboardTeam,
} from "@pcobooster/contracts/http/people-schemas";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { computeNewVolunteers } from "@pcobooster/planning-center-models/new-volunteers";
import {
  nextOpenPlan,
  plansTheyMayServe,
  plansUntilFree,
} from "@pcobooster/planning-center-models/person-availability";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePersonBlockouts } from "@/hooks/use-person-blockouts";
import { createPlanTimesQueryOptions } from "@/hooks/use-plan-times";
import { teamPositionPeopleQueryOptions } from "@/hooks/use-team-position-people";
import { currentDate } from "@/lib/clock";
import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

/** New people on these teams; empty until each team's positions have answered. */
export const useNewVolunteers = ({
  teams,
  members,
  todayKey,
  enabled,
}: {
  teams: readonly PeopleDashboardTeam[];
  members: readonly PeopleDashboardPerson[];
  todayKey: string;
  enabled: boolean;
}) => {
  const positions = useQueries({
    queries: teams.map(({ id }) => ({
      ...teamPositionPeopleQueryOptions(id),
      enabled,
    })),
    combine: (results) => results.map(({ data }) => data?.positions),
  });
  return useMemo(() => {
    const loaded = teams.flatMap((team, index) => {
      const teamPositions = positions[index];
      return teamPositions === undefined
        ? []
        : [{ team, positions: teamPositions }];
    });
    // A team still loading could hold someone's earlier position.
    return loaded.length === teams.length
      ? computeNewVolunteers(loaded, members, todayKey)
      : [];
  }, [members, positions, teams, todayKey]);
};

/**
 * The soonest plan of a service type in the next 30 days that someone could still serve: null
 * without one, undefined until it is known.
 */
export const useNextOpenPlan = (
  { id: personId, rhythm }: Pick<PeopleDashboardPerson, "id" | "rhythm">,
  serviceTypeId: string
) => {
  const orgTimeZone = useOrganizationTimeZone();
  const now = currentDate();
  const startDay = formatCalendarDayInTimeZone(now, orgTimeZone);
  const { data: blockouts } = usePersonBlockouts(personId);
  const { data: plans } = useQuery({
    queryKey: queryKeys.planWindow(serviceTypeId, startDay, "30"),
    queryFn: async (context) =>
      await callForQuery(context, productClient, (api) =>
        api.catalog.planWindow({
          params: { serviceTypeId },
          query: { startDay, days: "30" },
        })
      ),
    staleTime: 5 * 60 * 1000,
  });
  const possible =
    plans === undefined || blockouts === undefined
      ? null
      : plansUntilFree(
          plansTheyMayServe(
            plans,
            { blockouts, declinedDays: rhythm.declinedAhead },
            now,
            orgTimeZone
          )
        );
  const times = useQueries({
    queries: (possible ?? []).map(({ plan, needsTimes }) => ({
      ...createPlanTimesQueryOptions(serviceTypeId, plan.id),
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
        orgTimeZone
      );
};
