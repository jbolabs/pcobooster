import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import {
  openSlotCount,
  usesRoster,
} from "@pcobooster/planning-center-models/open-seats";
import type {
  FilledPositionPerson,
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

/** A date someone could have instead of theirs. */
export interface DateChange {
  planId: string;
  /** That plan's sort instant as an ISO string. */
  dateKey: string;
  /** The position on that plan, whose id can differ from plan to plan. */
  position: TeamPosition;
  /** Who would take their date in return; null for an open spot. */
  person: (FilledPositionPerson & { personId: string }) | null;
}

interface TradePlan {
  planId: string;
  dateKey: string;
  groups: readonly TeamPositionGroup[];
}

export const isOnPlan = (
  groups: readonly TeamPositionGroup[],
  personId: string
): boolean =>
  groups.some(({ positions }) =>
    positions.some(({ filledPeople = [] }) =>
      filledPeople.some((person) => person.personId === personId)
    )
  );

/** Whether they are one position, whose id can differ from plan to plan. */
export const isSamePosition = (
  a: Pick<TeamPosition, "teamId" | "name">,
  b: Pick<TeamPosition, "teamId" | "name">
): boolean =>
  a.teamId === b.teamId &&
  a.name.trim().toLowerCase() === b.name.trim().toLowerCase();

/**
 * What putting someone on one spot of another plan would change: a trade with `to.person`, or a
 * move to an open spot when that is null. Null for another position, a full one, or a plan either
 * of them already serves on. Whether they are free is for the caller to check.
 */
export const dateChangeTo = ({
  from,
  to: { groups, person, ...to },
}: {
  from: {
    planId: string;
    groups: readonly TeamPositionGroup[];
    position: Pick<TeamPosition, "teamId" | "name">;
    personId: string;
  };
  to: TradePlan & {
    position: TeamPosition;
    person: FilledPositionPerson | null;
  };
}): DateChange | null => {
  if (
    from.planId === to.planId ||
    !usesRoster(to.position) ||
    !isSamePosition(from.position, to.position) ||
    isOnPlan(groups, from.personId)
  ) {
    return null;
  }
  if (person === null) {
    return openSlotCount(to.position) > 0 ? { ...to, person } : null;
  }
  const { personId } = person;
  return isNonEmptyString(personId) && !isOnPlan(from.groups, personId)
    ? { ...to, person: { ...person, personId } }
    : null;
};

/**
 * The same position on the other plans, soonest first: everyone on it who is free on this one, then
 * its open spot. Nobody is put on a plan they already serve on. Whether the first person is free on
 * the other date is for the caller to check.
 */
export const findDateChanges = ({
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
}): DateChange[] => {
  const from = {
    planId,
    groups: plans.find((plan) => plan.planId === planId)?.groups ?? [],
    position,
    personId,
  };
  const changes: DateChange[] = [];
  for (const plan of plans) {
    for (const other of plan.groups.flatMap(({ positions }) => positions)) {
      const free = (other.filledPeople ?? []).filter((person) =>
        freeIds.has(person.personId ?? "")
      );
      for (const person of [...free, null]) {
        const change = dateChangeTo({
          from,
          to: { ...plan, position: other, person },
        });
        if (change !== null) {
          changes.push(change);
        }
      }
    }
  }
  return changes.toSorted((a, b) => a.dateKey.localeCompare(b.dateKey));
};
