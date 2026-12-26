import { openSlotCount } from "@pcobooster/planning-center-models/open-seats";
import { canTakeOver } from "@pcobooster/planning-center-models/person-openings";
import type {
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

/** A position with everyone who can be put in it. */
export interface PositionRoster {
  readonly id: string;
  /** Tags decide who is on it, so `people` isn't everyone. */
  readonly filledByTags: boolean;
  readonly people: readonly { readonly personId: string }[];
}

/**
 * Who is left for a position's open spots once others are away or already serving, when that is
 * one person or fewer than the spots. Null when there is a choice, nothing to fill, or no telling
 * who could, and when nobody is ruled out: a position with few people is that way every week.
 */
export const scarceCover = (
  groups: readonly TeamPositionGroup[],
  position: TeamPosition,
  roster: PositionRoster | undefined,
  /** Everyone on the team who isn't away then. */
  presentIds: ReadonlySet<string>
): string[] | null => {
  const declines = position.declinedPeople ?? [];
  const spots = Math.max(openSlotCount(position), declines.length);
  if (spots === 0 || roster === undefined || roster.filledByTags) {
    return null;
  }
  const positionIds = new Set([roster.id]);
  const declinedIds = new Set(declines.map(({ personId }) => personId));
  const everyone = [...new Set(roster.people.map(({ personId }) => personId))];
  const free = everyone.filter(
    (personId) =>
      presentIds.has(personId) &&
      !declinedIds.has(personId) &&
      canTakeOver(groups, position, personId, positionIds)
  );
  return free.length < everyone.length &&
    (free.length <= 1 || free.length < spots)
    ? free
    : null;
};
