import { UserAdd01Icon, UserIcon } from "@hugeicons/core-free-icons";
import type { PeopleDashboardRosterPerson } from "@pcobooster/contracts/http/people-schemas";
import {
  isAwayFor,
  plansTheyMayServe,
} from "@pcobooster/planning-center-models/person-availability";
import {
  positionIdsOf,
  standingOn,
} from "@pcobooster/planning-center-models/person-openings";
import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import type {
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";

import type { PaletteEntry } from "@/components/command-palette/palette-entry";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { peopleDashboardRosterQueryOptions } from "@/hooks/use-people-dashboard";
import { personBlockoutsQueryOptions } from "@/hooks/use-person-blockouts";
import { createPlanTimesQueryOptions } from "@/hooks/use-plan-times";
import { teamPositionPeopleQueryOptions } from "@/hooks/use-team-position-people";
import { rankCommands } from "@/lib/command-search";
import { ReplayMask } from "@/lib/replay-mask";
import { planSlotLink } from "@/lib/schedule-navigation";
import { addWithUndo } from "@/lib/schedule/add-with-undo";

/** A plan of the day, with who is on it and what is open. */
export interface PlanRoster {
  readonly plan: ServicePlanRow;
  readonly groups: readonly TeamPositionGroup[];
  readonly canScheduleTeam: (teamId: string) => boolean;
}

/** Each costs their own blocked days. */
const PEOPLE_OFFERED = 2;
/** Their name, not only a team they are on. */
const MATCHES_NAME = 2;
const POSITIONS_OFFERED = 3;
/** A plan already under way today can still take someone. */
const ANY_TIME = new Date(0);
const NO_PEOPLE: readonly PeopleDashboardRosterPerson[] = [];

/** The day’s people named by the search, with what they are free for and already on. */
const usePeopleOnDay = (rosters: readonly PlanRoster[], rest: string) => {
  const orgTimeZone = useOrganizationTimeZone();
  // The search has asked for this list already.
  const roster = useQuery({
    ...peopleDashboardRosterQueryOptions,
    enabled: false,
  });
  const people =
    rosters.length === 0 || rest === ""
      ? NO_PEOPLE
      : rankCommands(
          roster.data?.people ?? NO_PEOPLE,
          ({ name, teams }) => ({ label: name, keywords: teams.join(", ") }),
          rest,
          PEOPLE_OFFERED
        ).flatMap(({ item, score }) => (score >= MATCHES_NAME ? [item] : []));
  const teams = (roster.data?.teams ?? []).filter(
    (team) =>
      people.some(({ id }) => team.personIds.includes(id)) &&
      rosters.some(
        ({ plan, canScheduleTeam }) =>
          plan.serviceTypeId === team.serviceTypeId && canScheduleTeam(team.id)
      )
  );
  const positions = useQueries({
    queries: teams.map(({ id }) => teamPositionPeopleQueryOptions(id)),
  });
  const blockouts = useQueries({
    queries: people.map(({ id }) => personBlockoutsQueryOptions(id)),
  });
  // Only a blocked part of a day depends on when a plan meets.
  const timed = rosters.flatMap(({ plan }) =>
    blockouts.some(({ data = [] }) =>
      plansTheyMayServe(
        [plan],
        { blockouts: data, declinedDays: [] },
        ANY_TIME,
        orgTimeZone
      ).some(({ needsTimes }) => needsTimes)
    )
      ? [plan]
      : []
  );
  const times = useQueries({
    queries: timed.map(({ serviceTypeId, planId }) =>
      createPlanTimesQueryOptions(serviceTypeId, planId)
    ),
  });
  const queries = [...positions, ...blockouts, ...times];
  const ready = queries.every(({ data }) => data !== undefined);
  const isAway = (plan: ServicePlanRow, index: number): boolean => {
    const blocked = blockouts[index]?.data ?? [];
    const [possible] = plansTheyMayServe(
      [plan],
      { blockouts: blocked, declinedDays: [] },
      ANY_TIME,
      orgTimeZone
    );
    return (
      possible === undefined ||
      (possible.needsTimes &&
        isAwayFor(
          possible.plan.sortDate,
          times[timed.indexOf(plan)]?.data ?? [],
          blocked,
          orgTimeZone
        ))
    );
  };
  return {
    queries,
    people: ready
      ? people.map((person, index) => {
          const positionIds = new Set(
            positions.flatMap(({ data }) =>
              positionIdsOf(data?.positions ?? [], person.id)
            )
          );
          return {
            person,
            plans: rosters.map(({ plan, groups }) => ({
              plan,
              standing: standingOn(groups, person.id, positionIds),
              away: isAway(plan, index),
            })),
          };
        })
      : [],
  };
};

/** The position is at the end of the row, where a long name can’t push it out. */
const offerLabel = (
  position: TeamPosition,
  open: boolean,
  elsewhere: TeamPosition | undefined
): string => {
  if (elsewhere !== undefined) {
    return `${position.name}, also on ${elsewhere.name}`;
  }
  return open ? `${position.name}, open` : position.name;
};

/**
 * Someone named with a day: what they are already on, or each of their positions to schedule
 * them in. Away or declined is said instead, and opens their page or that spot.
 */
export const usePersonDayEntries = (
  rosters: readonly PlanRoster[],
  rest: string,
  dateLabel: string
) => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { people, queries } = usePeopleOnDay(rosters, rest);
  const entries = people.flatMap(({ person, plans }) => {
    const name = <ReplayMask>{person.name}</ReplayMask>;
    const [on] = plans.flatMap(({ standing }) =>
      standing.kind === "on" ? [standing.position] : []
    );
    return plans.flatMap(({ plan, standing, away }): PaletteEntry[] => {
      const id = `person:${person.id}:${plan.planId}`;
      const { serviceTypeId, planId } = plan;
      const detail = rosters.length > 1 ? plan.serviceTypeName : null;
      if (standing.kind !== "off") {
        const { position } = standing;
        return [
          {
            id,
            icon: UserIcon,
            label: name,
            detail,
            meta: `${standing.kind === "on" ? "On" : "Declined"} ${position.name}`,
            run: () => {
              void navigate(
                planSlotLink({
                  serviceTypeId,
                  planId,
                  view: "assign",
                  teamId: position.teamId,
                  positionId: position.id,
                })
              );
            },
          },
        ];
      }
      if (standing.positions.length === 0) {
        return [];
      }
      if (away) {
        return [
          {
            id,
            icon: UserIcon,
            label: name,
            detail,
            meta: "Away",
            run: () => {
              void navigate({
                to: "/people/$personId",
                params: { personId: person.id },
              });
            },
          },
        ];
      }
      return standing.positions.slice(0, POSITIONS_OFFERED).map((position) => ({
        id: `${id}:${position.id}`,
        icon: UserAdd01Icon,
        label: <>Add {name}</>,
        detail,
        meta: offerLabel(position, standing.open, on),
        run: () => {
          void addWithUndo(
            queryClient,
            {
              slot: {
                serviceTypeId,
                planId,
                teamId: position.teamId,
                teamName: position.teamName,
                positionId: position.id,
                positionName: position.name,
              },
              person: {
                id: person.id,
                fullName: person.name,
                photoThumbnailUrl: person.photoThumbnailUrl,
              },
            },
            { day: dateLabel }
          );
        },
      }));
    });
  });
  return { entries, queries };
};
