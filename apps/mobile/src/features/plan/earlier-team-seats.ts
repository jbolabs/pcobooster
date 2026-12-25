import {
  keepEarlierTeam,
  secondSeatsOf,
  suggestablePeople,
} from "@pcobooster/planning-center-models/lineup-suggestions";
import type {
  EarlierTeam,
  SuggestedLineup,
} from "@pcobooster/planning-center-models/lineup-suggestions";
import { earlierTeamSeats } from "@pcobooster/planning-center-models/open-seats";
import type {
  PersonWithAvailability,
  Plan,
} from "@pcobooster/planning-center-models/types";
import type { QueryClient } from "@tanstack/react-query";

import { loadWeeksCandidates } from "./lineup-weeks";
import type { LineupWeek } from "./lineup-weeks";
import { planReads } from "./reads";
import type { PlanReadContext } from "./reads";

/** The plan to fill, as it was when the sheet opened. */
export type PlanBefore = Omit<LineupWeek, "seats">;

export interface EarlierTeamSeats {
  week: LineupWeek;
  /** Who had each seat. */
  team: EarlierTeam;
  /** Everyone who could take each seat, by seat key. */
  choices: ReadonlyMap<string, readonly PersonWithAvailability[]>;
  /** The earlier team where they are free, and the best people left where they aren't. */
  suggested: SuggestedLineup;
  /** False when the earlier plan had no one on it at all. */
  hadPeople: boolean;
}

/** Suggests an earlier plan's team for whatever `plan` doesn't already have of it. */
export const loadEarlierTeam = async (
  context: PlanReadContext,
  cache: QueryClient,
  plan: PlanBefore,
  source: Pick<Plan, "id" | "seriesId">
): Promise<EarlierTeamSeats> => {
  const { planId, serviceTypeId } = plan.ids;
  const earlier = await cache.query(
    planReads.groups(context, {
      serviceTypeId,
      planId: source.id,
      seriesId: source.seriesId ?? undefined,
    })
  );
  const left = earlierTeamSeats(planId, earlier, plan.groups);
  const week = { ...plan, seats: left.map(({ seat }) => seat) };
  const team = new Map(
    left.flatMap(({ seat, person }) =>
      person === null ? [] : [[seat.key, person] as const]
    )
  );
  const [loaded] =
    left.length === 0 ? [] : await loadWeeksCandidates(context, cache, [week]);
  const choices = suggestablePeople(
    loaded?.seats ?? [],
    planId,
    secondSeatsOf(team)
  );
  return {
    week,
    team,
    choices,
    suggested: keepEarlierTeam(choices, team),
    hadPeople:
      left.length > 0 || earlierTeamSeats(planId, earlier, []).length > 0,
  };
};
