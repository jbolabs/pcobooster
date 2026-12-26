import type {
  DeclinedPositionPerson,
  FilledPositionPerson,
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { allOpenSlots } from "@pcobooster/planning-center-models/usual-staffing";

import type { AssignmentIdentity } from "./assignment";

export type PersonStatus = "confirmed" | "pending" | "declined";
export const statusCodes = {
  confirmed: "C",
  pending: "U",
  declined: "D",
} as const;

/** Raw status wins over the mapped status. */
export const personStatus = (
  person: Pick<FilledPositionPerson, "rawStatus" | "status">
): PersonStatus => {
  const raw = person.rawStatus.trim().toLowerCase();
  if (raw === "c" || raw === "confirmed") {
    return "confirmed";
  }
  if (raw === "d" || raw.includes("declined") || raw.includes("removed")) {
    return "declined";
  }
  return person.status === "confirmed" ? "confirmed" : "pending";
};

export const openSlots = (position: TeamPosition): number =>
  Math.max(0, position.neededCount ?? 0);
export const filled = (position: TeamPosition): number =>
  (position.filledConfirmedCount ?? 0) + (position.filledPendingCount ?? 0);
export const isTemporary = (position: TeamPosition): boolean =>
  position.source !== undefined && position.source !== "team_position";
/** Only existing needed-position records can be adjusted, usually left open or not. */
export const canAddSlot = (position: TeamPosition): boolean =>
  allOpenSlots(position) > 0 || (position.neededPositionId ?? "") !== "";
export const canRemoveSlot = (position: TeamPosition): boolean =>
  allOpenSlots(position) > 0;

export const staffing = (groups: readonly TeamPositionGroup[]) => {
  const result = { confirmed: 0, pending: 0, declined: 0, open: 0 };
  for (const group of groups) {
    for (const position of group.positions) {
      result.confirmed += position.filledConfirmedCount ?? 0;
      result.pending += position.filledPendingCount ?? 0;
      result.open += openSlots(position);
      result.declined +=
        (position.declinedPeople?.length ?? 0) +
        (position.filledPeople ?? []).filter(
          (person) => personStatus(person) === "declined"
        ).length;
    }
  }
  return result;
};

/** Format an English list of names in lineup order, also on Hermes. */
export const listFormat = (names: readonly string[]): string => {
  if (names.length < 2) {
    return names[0] ?? "";
  }
  if (names.length === 2) {
    return names.join(" and ");
  }
  return `${names.slice(0, -1).join(", ")}, and ${names.at(-1) ?? ""}`;
};

/** Declines still to cover once this person's status changes: only their own can come or go. */
const declinesAfter = (
  declines: readonly DeclinedPositionPerson[],
  person: FilledPositionPerson,
  status: PersonStatus | "remove"
): DeclinedPositionPerson[] => {
  const personId = person.personId ?? person.id;
  const others = declines.filter((decline) => decline.personId !== personId);
  return status === "declined"
    ? [
        ...others,
        {
          planPersonId: person.planPersonId,
          personId,
          name: person.name,
          photoThumbnailUrl: person.photoThumbnailUrl ?? null,
          reason: null,
        },
      ]
    : others;
};

/**
 * Declines and removals take the person off the roster. Planning Center reopens the spot of someone
 * removed; a declined person stays on the position as a decline to cover.
 */
export const editRosterPerson = (
  groups: readonly TeamPositionGroup[],
  identity: AssignmentIdentity,
  status: PersonStatus | "remove"
): TeamPositionGroup[] =>
  groups.map((group) => ({
    ...group,
    positions: group.positions.map((position) => {
      if (
        position.teamId !== identity.teamId ||
        position.id !== identity.positionId
      ) {
        return position;
      }
      const person = position.filledPeople?.find(
        (candidate) =>
          (candidate.personId ?? candidate.id) === identity.personId
      );
      if (person === undefined) {
        return status === "remove" && position.declinedPeople !== undefined
          ? {
              ...position,
              declinedPeople: position.declinedPeople.filter(
                ({ personId }) => personId !== identity.personId
              ),
            }
          : position;
      }
      const removes = status === "remove" || status === "declined";
      const people = position.filledPeople ?? [];
      const updatedPeople = removes
        ? people.filter(
            (candidate) =>
              (candidate.personId ?? candidate.id) !== identity.personId
          )
        : people
            .map((candidate) =>
              (candidate.personId ?? candidate.id) === identity.personId
                ? { ...candidate, status, rawStatus: statusCodes[status] }
                : candidate
            )
            .toSorted((a, b) => {
              if (a.status !== b.status) {
                return a.status === "confirmed" ? -1 : 1;
              }
              return a.name.localeCompare(b.name);
            });
      return {
        ...position,
        filledPeople: updatedPeople,
        neededCount:
          status === "remove"
            ? (position.neededCount ?? 0) + 1
            : position.neededCount,
        declinedPeople: declinesAfter(
          position.declinedPeople ?? [],
          person,
          status
        ),
        filledConfirmedCount: updatedPeople.filter(
          (candidate) => candidate.status === "confirmed"
        ).length,
        filledPendingCount: updatedPeople.filter(
          (candidate) => candidate.status === "pending"
        ).length,
      };
    }),
  }));

export const adjustOpenSlots = (
  groups: readonly TeamPositionGroup[],
  teamId: string,
  positionId: string,
  change: "add" | "remove"
): TeamPositionGroup[] =>
  groups.map((group) =>
    group.teamId === teamId
      ? {
          ...group,
          positions: group.positions.map((position) =>
            position.id === positionId
              ? {
                  ...position,
                  neededCount: Math.max(
                    0,
                    openSlots(position) + (change === "add" ? 1 : -1)
                  ),
                }
              : position
          ),
        }
      : group
  );

/** What the lineup can narrow to: one of the counts at its top. */
export type LineupFocus = PersonStatus | "open";

/**
 * The teams and positions behind one of the lineup's counts: positions with open spots, or the
 * people with that status. Focusing on something that is all taken care of shows everyone again.
 */
export const focusLineup = (
  groups: readonly TeamPositionGroup[],
  focus: LineupFocus | null
): readonly TeamPositionGroup[] => {
  if (focus === null || staffing(groups)[focus] === 0) {
    return groups;
  }
  const focused = (position: TeamPosition): TeamPosition[] => {
    if (focus === "open") {
      return openSlots(position) > 0 ? [position] : [];
    }
    const filledPeople = (position.filledPeople ?? []).filter(
      (person) => personStatus(person) === focus
    );
    const declinedPeople =
      focus === "declined" ? position.declinedPeople : undefined;
    return filledPeople.length > 0 || (declinedPeople?.length ?? 0) > 0
      ? [{ ...position, filledPeople, declinedPeople }]
      : [];
  };
  return groups.flatMap((group) => {
    const positions = group.positions.flatMap(focused);
    return positions.length > 0 ? [{ ...group, positions }] : [];
  });
};
