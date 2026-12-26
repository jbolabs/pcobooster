import type { TeamAway } from "@pcobooster/client/team-away";
import { scarceCover } from "@pcobooster/planning-center-models/scarce-cover";
import type { TeamPosition } from "@pcobooster/planning-center-models/types";
import { useQuery } from "@tanstack/react-query";

import { usePlanControls } from "@/hooks/use-planning-center-access";
import { teamPositionPeopleQueryOptions } from "@/hooks/use-team-position-people";
import type { WeekPlan } from "@/hooks/use-weeks";

const coverLabel = (names: readonly string[]): string => {
  const [first] = names;
  if (first === undefined) {
    return "No one free";
  }
  return names.length === 1
    ? `Only ${first} free`
    : `Only ${names.length} free`;
};

/**
 * Says how few people are left for an open spot, for whoever schedules the team. It waits for who
 * is away, and stays quiet where there is a choice.
 */
export const useScarceCover = (
  serviceTypeId: string,
  teamId: string,
  away: TeamAway | null | undefined
) => {
  const { canScheduleTeam } = usePlanControls(serviceTypeId);
  const { data } = useQuery({
    ...teamPositionPeopleQueryOptions(teamId),
    enabled: canScheduleTeam(teamId) && away !== undefined && away !== null,
  });
  const coverOf = (
    { plan, groups }: WeekPlan,
    position: TeamPosition | null
  ): string | null => {
    const awayMembers = away?.byPlanId.get(plan.id);
    if (
      away === undefined ||
      away === null ||
      awayMembers === undefined ||
      groups === undefined ||
      position === null ||
      !canScheduleTeam(teamId)
    ) {
      return null;
    }
    const awayIds = new Set(awayMembers.map(({ person }) => person.id));
    const present = new Map(
      away.members.flatMap(({ id, name }) =>
        awayIds.has(id) ? [] : [[id, name] as const]
      )
    );
    const free = scarceCover(
      groups,
      position,
      data?.positions.find(({ id }) => id === position.id),
      new Set(present.keys())
    );
    return free === null
      ? null
      : coverLabel(free.map((personId) => present.get(personId) ?? ""));
  };
  return coverOf;
};
