import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import { usesRoster } from "@pcobooster/planning-center-models/open-seats";
import type {
  FilledPositionPerson,
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

/** Someone who could take another person's date and give them theirs. */
export interface DateTrade {
  planId: string;
  /** That plan's sort instant as an ISO string. */
  dateKey: string;
  /** The position on that plan, whose id can differ from plan to plan. */
  position: TeamPosition;
  person: FilledPositionPerson & { personId: string };
}

interface TradePlan {
  planId: string;
  dateKey: string;
  groups: readonly TeamPositionGroup[];
}

const isOnPlan = (
  groups: readonly TeamPositionGroup[],
  personId: string
): boolean =>
  groups.some(({ positions }) =>
    positions.some(({ filledPeople = [] }) =>
      filledPeople.some((person) => person.personId === personId)
    )
  );

/**
 * Everyone on the same position of the other plans who is free on this one, soonest first. Nobody
 * is traded onto a plan they already serve on. Whether the first person is free on the other date
 * is for the caller to check.
 */
export const findDateTrades = ({
  planId,
  position,
  personId,
  freeIds,
  plans,
}: {
  planId: string;
  position: Pick<TeamPosition, "teamId" | "name">;
  /** Who wants to give this date away. */
  personId: string;
  /** Who could serve on this date. */
  freeIds: ReadonlySet<string>;
  plans: readonly TradePlan[];
}): DateTrade[] => {
  const name = position.name.trim().toLowerCase();
  const thisPlan = plans.find((plan) => plan.planId === planId)?.groups ?? [];
  const trades: DateTrade[] = [];
  for (const { planId: otherId, dateKey, groups } of plans) {
    if (otherId === planId || isOnPlan(groups, personId)) {
      continue;
    }
    const positions = groups.flatMap((group) =>
      group.teamId === position.teamId ? group.positions : []
    );
    for (const other of positions) {
      if (!usesRoster(other) || other.name.trim().toLowerCase() !== name) {
        continue;
      }
      for (const person of other.filledPeople ?? []) {
        const otherPersonId = person.personId;
        if (
          isNonEmptyString(otherPersonId) &&
          freeIds.has(otherPersonId) &&
          !isOnPlan(thisPlan, otherPersonId)
        ) {
          trades.push({
            planId: otherId,
            dateKey,
            position: other,
            person: { ...person, personId: otherPersonId },
          });
        }
      }
    }
  }
  return trades.toSorted((a, b) => a.dateKey.localeCompare(b.dateKey));
};
