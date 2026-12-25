/** The scheduled people a leader has to chase before a plan is ready. */
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { getSchedulingNotificationState } from "@pcobooster/planning-center-models/scheduling-notifications";
import type {
  FilledPositionPerson,
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

/** Someone on a position. A person on two positions has two, each with its own answer. */
export interface Assignment {
  readonly position: TeamPosition;
  readonly person: FilledPositionPerson;
}

const assignmentsOf = (groups: readonly TeamPositionGroup[]): Assignment[] =>
  groups.flatMap(({ positions }) =>
    positions.flatMap((position) =>
      (position.filledPeople ?? []).map((person) => ({ position, person }))
    )
  );

/** When Planning Center last asked them, in milliseconds; null while they haven't been. */
const askedAt = ({ person: { notification } }: Assignment): number | null =>
  getSchedulingNotificationState(notification) === "sent"
    ? Date.parse(notification?.sentAt ?? "") || null
    : null;

/** Sorts after any date, and subtracts from itself. */
const NEVER = Number.MAX_SAFE_INTEGER;

/** Everyone who hasn't answered, whoever was asked longest ago first and anyone not asked last. */
export const unansweredAssignments = (
  groups: readonly TeamPositionGroup[]
): Assignment[] =>
  assignmentsOf(groups)
    .filter(({ person }) => person.status === "pending")
    .toSorted((a, b) => (askedAt(a) ?? NEVER) - (askedAt(b) ?? NEVER));

/** Every position held by one of these people, in lineup order. */
export const assignmentsOfPeople = (
  groups: readonly TeamPositionGroup[],
  people: ReadonlyMap<string, unknown>
): Assignment[] =>
  assignmentsOf(groups).filter(({ person }) =>
    people.has(person.personId ?? "")
  );

/** People, however many positions each has. */
export const countPeople = (assignments: readonly Assignment[]): number =>
  new Set(
    assignments.map(({ person }) => person.personId ?? person.planPersonId)
  ).size;

/** "asked Dec 14", or that Planning Center hasn't asked them. Null when it doesn't say. */
export const askedLabel = (
  assignment: Assignment,
  orgTimeZone: string
): string | null => {
  const asked = askedAt(assignment);
  if (asked !== null) {
    return `asked ${formatCalendarDateLabel(new Date(asked), orgTimeZone, "monthDay")}`;
  }
  return getSchedulingNotificationState(assignment.person.notification) ===
    "unsent"
    ? "not notified yet"
    : null;
};
