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

/** One plan's request to someone who hasn't answered it. */
export interface UnansweredRequest extends Assignment {
  readonly planId: string;
}

/** Someone with requests to answer, so they can be asked about all of them at once. */
export interface UnansweredPerson {
  readonly key: string;
  readonly person: FilledPositionPerson;
  /** In the order the plans were given. */
  readonly requests: readonly UnansweredRequest[];
}

export interface UnansweredPeople {
  readonly asked: readonly UnansweredPerson[];
  /** Not told by Planning Center yet, so there is no answer to wait for. */
  readonly unsent: readonly UnansweredPerson[];
}

/** Planning Center hasn't told them yet, so they can't see the request. */
const isUnsent = ({ person }: Assignment): boolean =>
  getSchedulingNotificationState(person.notification) === "unsent";

const requestsByPerson = (
  requests: readonly UnansweredRequest[]
): UnansweredPerson[] => {
  const byKey = new Map<string, UnansweredRequest[]>();
  for (const request of requests) {
    const key = request.person.personId ?? request.person.planPersonId;
    byKey.set(key, [...(byKey.get(key) ?? []), request]);
  }
  const firstAsked = (asked: readonly UnansweredRequest[]) =>
    Math.min(...asked.map((request) => askedAt(request) ?? NEVER));
  return [...byKey]
    .toSorted(([, a], [, b]) => firstAsked(a) - firstAsked(b))
    .flatMap(([key, theirs]) => {
      const [first] = theirs;
      return first === undefined
        ? []
        : [{ key, person: first.person, requests: theirs }];
    });
};

/**
 * Everyone who hasn't answered on any of these plans, once each, whoever has waited longest
 * first. Whoever Planning Center hasn't told yet can't answer, so they come apart.
 */
export const unansweredPeople = (
  plans: readonly {
    readonly planId: string;
    readonly groups: readonly TeamPositionGroup[];
  }[]
): UnansweredPeople => {
  const requests = plans.flatMap(({ planId, groups }) =>
    unansweredAssignments(groups).map((assignment) => ({
      ...assignment,
      planId,
    }))
  );
  return {
    asked: requestsByPerson(requests.filter((request) => !isUnsent(request))),
    unsent: requestsByPerson(requests.filter(isUnsent)),
  };
};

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
  return isUnsent(assignment) ? "not notified yet" : null;
};
