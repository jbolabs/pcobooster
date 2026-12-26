/** Giving someone the position they have one week on other weeks too. */
import { isSamePosition } from "@pcobooster/planning-center-models/date-changes";
import { openingsFor } from "@pcobooster/planning-center-models/person-openings";
import type {
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

/** How one week stands for someone and a position of theirs. */
export type PersonWeek =
  /** Already on that plan, in the positions named. */
  | {
      readonly kind: "scheduled";
      readonly positionNames: readonly string[];
      /** What takes them off that plan; null unless this position is all they do there. */
      readonly planPersonId: string | null;
    }
  /** They said no to this position that week. */
  | { readonly kind: "declined" }
  | { readonly kind: "open"; readonly position: TeamPosition }
  /** Nobody else is needed there. */
  | { readonly kind: "full" };

/** Whether they are free is for the caller to check. */
export const personWeek = (
  groups: readonly TeamPositionGroup[],
  personId: string,
  position: Pick<TeamPosition, "name" | "teamId">
): PersonWeek => {
  const positions = groups.flatMap((group) => group.positions);
  const assignments = positions.flatMap((other) =>
    (other.filledPeople ?? []).flatMap((person) =>
      person.personId === personId
        ? [{ position: other, planPersonId: person.planPersonId }]
        : []
    )
  );
  const [only] = assignments;
  if (only !== undefined) {
    return {
      kind: "scheduled",
      positionNames: assignments.map((assignment) => assignment.position.name),
      planPersonId:
        assignments.length === 1 && isSamePosition(only.position, position)
          ? only.planPersonId
          : null,
    };
  }
  const same = positions.filter((other) => isSamePosition(other, position));
  if (
    same.some(({ declinedPeople = [] }) =>
      declinedPeople.some((person) => person.personId === personId)
    )
  ) {
    return { kind: "declined" };
  }
  const [open] = openingsFor(
    groups,
    personId,
    new Set(same.map(({ id }) => id))
  );
  return open === undefined
    ? { kind: "full" }
    : { kind: "open", position: open };
};
