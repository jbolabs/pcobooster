import { isDeclinedAssignmentStatus } from "@pcobooster/planning-center-models/candidate-frequency";
import type { SuggestedLineup } from "@pcobooster/planning-center-models/lineup-suggestions";
import type { PersonWithAvailability } from "@pcobooster/planning-center-models/types";

type Suggestable = ReadonlyMap<string, readonly PersonWithAvailability[]>;

/**
 * What each nearby plan two teammates share costs, in points of tiredness. Small, so it only
 * chooses between people who are about as rested as each other.
 */
const SHARED_PLAN_COST = 2;
const MAX_ROUNDS = 10;

const plansServed = ({ serviceHistory }: PersonWithAvailability): Set<string> =>
  new Set(
    (serviceHistory ?? []).flatMap(({ planId, status, timeType }) =>
      planId === undefined ||
      timeType === "rehearsal" ||
      isDeclinedAssignmentStatus(status)
        ? []
        : [planId]
    )
  );

interface Seat {
  key: string;
  team: string | undefined;
  /** What each person scores in this seat; absent means they can't take it. */
  scores: ReadonlyMap<string, number>;
}

const seatValue = (
  { key, team, scores }: Seat,
  personId: string,
  lineup: ReadonlyMap<string, string | null>,
  teams: ReadonlyMap<string, string>,
  served: ReadonlyMap<string, ReadonlySet<string>>
): number => {
  const plans = [...(served.get(personId) ?? [])];
  let shared = 0;
  for (const [otherKey, otherId] of lineup) {
    if (otherKey !== key && otherId !== null && teams.get(otherKey) === team) {
      const others = served.get(otherId);
      shared += plans.filter((planId) => others?.has(planId) === true).length;
    }
  }
  return (scores.get(personId) ?? 0) - shared * SHARED_PLAN_COST;
};

/**
 * Changes a suggested lineup so teammates who keep serving together are split up, where someone
 * about as rested is free. Every filled seat stays filled. `teams` gives each seat's team:
 * only people on the same team count as serving together.
 */
export const varyPairings = (
  lineup: SuggestedLineup,
  suggestable: Suggestable,
  teams: ReadonlyMap<string, string>
): SuggestedLineup => {
  const served = new Map<string, Set<string>>();
  for (const people of suggestable.values()) {
    for (const person of people) {
      served.set(person.id, plansServed(person));
    }
  }
  const seats = [...suggestable].map(([key, people]) => ({
    key,
    team: teams.get(key),
    scores: new Map(
      people.map(({ id, recommendationScore }) => [
        id,
        recommendationScore ?? 0,
      ])
    ),
  }));
  const next = new Map(lineup);
  const value = (seat: Seat, personId: string) =>
    seatValue(seat, personId, next, teams, served);

  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    let changed = false;
    for (const seat of seats) {
      const current = next.get(seat.key) ?? null;
      if (current === null) {
        continue;
      }
      const taken = new Set(next.values());
      let best = { personId: current, value: value(seat, current) };
      for (const personId of seat.scores.keys()) {
        const candidate = taken.has(personId)
          ? Number.NEGATIVE_INFINITY
          : value(seat, personId);
        if (candidate > best.value) {
          best = { personId, value: candidate };
        }
      }
      if (best.personId !== current) {
        next.set(seat.key, best.personId);
        changed = true;
      }
    }
    if (!changed) {
      break;
    }
  }
  return next;
};
