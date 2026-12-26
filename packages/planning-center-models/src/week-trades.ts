/** Two weeks of one service type taking each other's team. */
import { isOnPlan } from "@pcobooster/planning-center-models/date-changes";
import type { DateChange } from "@pcobooster/planning-center-models/date-changes";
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

export interface TradedWeek {
  readonly planId: string;
  /** The plan's sort instant as an ISO string. */
  readonly dateKey: string;
  /** Every team on the plan, so nobody is put on it twice. */
  readonly groups: readonly TeamPositionGroup[];
  readonly awayIds: ReadonlySet<string>;
}

/** Someone's place on one of the weeks. */
export interface WeekPlace {
  readonly week: TradedWeek;
  readonly position: TeamPosition;
  readonly person: FilledPositionPerson & { readonly personId: string };
}

/** One place that changes weeks, with whoever or whatever it changes with. */
export interface PlaceChange {
  readonly from: WeekPlace;
  readonly to: DateChange;
}

export type StayReason = "away" | "declined" | "scheduled" | "full";

export interface StayingPlace {
  readonly place: WeekPlace;
  /** Why the other week can't have them. */
  readonly reason: StayReason;
}

export interface TeamTrade {
  readonly changes: readonly PlaceChange[];
  readonly staying: readonly StayingPlace[];
}

const positionKey = ({ name }: TeamPosition): string =>
  name.trim().toLowerCase();

const teamPositions = (week: TradedWeek, teamId: string): TeamPosition[] =>
  week.groups.flatMap((group) =>
    group.teamId === teamId ? group.positions.filter(usesRoster) : []
  );

const placesOn = (
  week: TradedWeek,
  positions: readonly TeamPosition[]
): WeekPlace[] =>
  positions.flatMap((position) =>
    (position.filledPeople ?? []).flatMap((person) => {
      const { personId } = person;
      return isNonEmptyString(personId)
        ? [{ week, position, person: { ...person, personId } }]
        : [];
    })
  );

/** What keeps someone off a week, other than there being no spot for them. */
const reasonToStay = (
  { person: { personId } }: WeekPlace,
  other: TradedWeek
): StayReason | null => {
  if (isOnPlan(other.groups, personId)) {
    return "scheduled";
  }
  if (other.awayIds.has(personId)) {
    return "away";
  }
  return other.groups.some(({ positions }) =>
    positions.some(({ declinedPeople = [] }) =>
      declinedPeople.some((person) => person.personId === personId)
    )
  )
    ? "declined"
    : null;
};

/**
 * What it takes for two weeks to swap one team: people on the same position take each other's
 * dates, and the rest take open spots. Whoever the other week can't have stays where they are.
 */
export const tradeTeam = (
  teamId: string,
  first: TradedWeek,
  second: TradedWeek
): TeamTrade => {
  const changes: PlaceChange[] = [];
  const staying: StayingPlace[] = [];
  const firstPositions = teamPositions(first, teamId);
  const secondPositions = teamPositions(second, teamId);
  const keys = new Set(
    [...firstPositions, ...secondPositions].map(positionKey)
  );

  const canLeave = (places: readonly WeekPlace[], other: TradedWeek) =>
    places.filter((place) => {
      const reason = reasonToStay(place, other);
      if (reason !== null) {
        staying.push({ place, reason });
      }
      return reason === null;
    });
  const fillOpen = (
    places: readonly WeekPlace[],
    other: TradedWeek,
    positions: readonly TeamPosition[]
  ) => {
    const open = positions.flatMap((position) =>
      Array.from({ length: openSlotCount(position) }, () => position)
    );
    for (const [index, place] of places.entries()) {
      const position = open[index];
      if (position === undefined) {
        staying.push({ place, reason: "full" });
      } else {
        const { planId, dateKey } = other;
        changes.push({
          from: place,
          to: { planId, dateKey, position, person: null },
        });
      }
    }
  };

  for (const key of keys) {
    const onFirst = firstPositions.filter((p) => positionKey(p) === key);
    const onSecond = secondPositions.filter((p) => positionKey(p) === key);
    const leavingFirst = canLeave(placesOn(first, onFirst), second);
    const leavingSecond = canLeave(placesOn(second, onSecond), first);
    const paired = Math.min(leavingFirst.length, leavingSecond.length);
    for (const [index, from] of leavingFirst.slice(0, paired).entries()) {
      const partner = leavingSecond[index];
      if (partner !== undefined) {
        const { planId, dateKey } = second;
        const { position, person } = partner;
        changes.push({ from, to: { planId, dateKey, position, person } });
      }
    }
    fillOpen(leavingFirst.slice(paired), second, onSecond);
    fillOpen(leavingSecond.slice(paired), first, onFirst);
  }
  return { changes, staying };
};
