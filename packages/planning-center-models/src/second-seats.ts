/**
 * Suggesting someone for a second position on the same plan. Small churches do this every week:
 * one person leads and plays, or runs sound at both services. A pair is suggested only when the
 * person held it together before and the seat would otherwise stay open.
 */
import { isDeclinedAssignmentStatus } from "@pcobooster/planning-center-models/candidate-frequency";
import {
  chooseForSeat,
  suggestablePeople,
  suggestLineup,
} from "@pcobooster/planning-center-models/lineup-suggestions";
import type {
  OpenSeat,
  SuggestedLineup,
} from "@pcobooster/planning-center-models/lineup-suggestions";
import {
  matchesAssignmentPosition,
  positionFromLabel,
} from "@pcobooster/planning-center-models/plan-assignment-labels";
import type { PersonWithAvailability } from "@pcobooster/planning-center-models/types";
import { varyPairings } from "@pcobooster/planning-center-models/varied-pairings";

/** An open seat and the position it is on. */
export interface PositionSeat extends OpenSeat {
  teamId: string;
  teamName: string;
  positionName: string;
}

type Choices = ReadonlyMap<string, readonly PersonWithAvailability[]>;
type NamedSeat = Omit<PositionSeat, "people">;
type SeatPosition = Pick<PositionSeat, "teamName" | "positionName">;

const isPosition = (
  label: string,
  { teamName, positionName }: SeatPosition
): boolean => matchesAssignmentPosition(label, positionName, teamName);

/** The positions someone had on each nearby plan, as "Team - Position" or bare names. */
const positionsByPlan = ({
  serviceHistory = [],
}: PersonWithAvailability): Set<string>[] => {
  const plans = new Map<string, Set<string>>();
  for (const { planId, status, teamName, teamPositionName } of serviceHistory) {
    if (planId !== undefined && !isDeclinedAssignmentStatus(status)) {
      const positions = plans.get(planId) ?? new Set<string>();
      positions.add(
        teamName === undefined
          ? teamPositionName
          : `${teamName} - ${teamPositionName}`
      );
      plans.set(planId, positions);
    }
  }
  return [...plans.values()];
};

/** History may leave the team out; a plan's own labels always name it. */
const isSameLabel = (heldLabel: string, planLabel: string): boolean => {
  const held = heldLabel.trim().toLowerCase();
  const onPlan = planLabel.trim().toLowerCase();
  return held === onPlan || held === positionFromLabel(onPlan);
};

/** Whether they can add `seat` to what they are on: they had all of it together before. */
const canAlsoTake = (
  person: PersonWithAvailability,
  seat: SeatPosition,
  otherSeats: readonly SeatPosition[]
): boolean => {
  const onPlan = person.selectedPlanAssignmentLabels ?? [];
  if (
    onPlan.some((label) => isPosition(label, seat)) ||
    otherSeats.some(
      ({ teamName, positionName }) =>
        teamName === seat.teamName && positionName === seat.positionName
    )
  ) {
    return false;
  }
  return positionsByPlan(person).some((positions) => {
    const had = [...positions];
    return (
      had.some((label) => isPosition(label, seat)) &&
      otherSeats.every((other) =>
        had.some((label) => isPosition(label, other))
      ) &&
      onPlan.every((label) => had.some((held) => isSameLabel(held, label)))
    );
  });
};

/** The other seats a lineup gives someone. */
const otherSeatsOf = (
  personId: string,
  seatKey: string,
  seats: readonly NamedSeat[],
  lineup: SuggestedLineup
): NamedSeat[] =>
  seats.filter(({ key }) => key !== seatKey && lineup.get(key) === personId);

/**
 * Everyone worth offering for each seat: whoever is free, best first, then people already on the
 * plan who have had this position together with theirs.
 */
export const seatChoices = (
  seats: readonly PositionSeat[],
  planId: string
): Map<string, PersonWithAvailability[]> => {
  const free = suggestablePeople(seats, planId);
  const all = suggestablePeople(seats, planId, () => true);
  return new Map(
    seats.map((seat) => {
      const freeHere = free.get(seat.key) ?? [];
      const freeIds = new Set(freeHere.map(({ id }) => id));
      const onPlan = (all.get(seat.key) ?? []).filter(
        (person) => !freeIds.has(person.id) && canAlsoTake(person, seat, [])
      );
      return [seat.key, [...freeHere, ...onPlan]];
    })
  );
};

/** Suggests a lineup for one plan, with second positions only where a seat would stay open. */
export const suggestPlanLineup = (
  seats: readonly PositionSeat[],
  planId: string
): SuggestedLineup => {
  const free = suggestablePeople(seats, planId);
  const lineup = new Map(
    varyPairings(
      suggestLineup(free),
      free,
      new Map(seats.map(({ key, teamId }) => [key, teamId]))
    )
  );
  const choices = seatChoices(seats, planId);
  for (const seat of seats) {
    if ((lineup.get(seat.key) ?? null) === null) {
      const second = choices
        .get(seat.key)
        ?.find((person) =>
          canAlsoTake(
            person,
            seat,
            otherSeatsOf(person.id, seat.key, seats, lineup)
          )
        );
      lineup.set(seat.key, second?.id ?? null);
    }
  }
  return lineup;
};

/**
 * Puts a chosen person (or nobody) in one seat. A seat they were suggested for goes to someone
 * else who is free; when nobody is, they keep both if they have had both before.
 */
export const choosePlanSeat = (
  lineup: SuggestedLineup,
  choices: Choices,
  seats: readonly NamedSeat[],
  seatKey: string,
  personId: string | null
): SuggestedLineup => {
  const next = new Map(chooseForSeat(lineup, choices, seatKey, personId));
  for (const seat of seats) {
    const person =
      seat.key !== seatKey &&
      lineup.get(seat.key) === personId &&
      (next.get(seat.key) ?? null) === null
        ? choices.get(seat.key)?.find(({ id }) => id === personId)
        : undefined;
    if (
      person !== undefined &&
      canAlsoTake(person, seat, otherSeatsOf(person.id, seat.key, seats, next))
    ) {
      next.set(seat.key, person.id);
    }
  }
  return next;
};

/** What else someone would be on if they take a seat: now, and in the rest of the lineup. */
export const alsoOn = (
  person: PersonWithAvailability,
  seatKey: string,
  seats: readonly NamedSeat[],
  lineup: SuggestedLineup
): string[] => [
  ...new Set([
    ...(person.selectedPlanAssignmentLabels ?? []).map(positionFromLabel),
    ...otherSeatsOf(person.id, seatKey, seats, lineup).map(
      ({ positionName }) => positionName
    ),
  ]),
];
