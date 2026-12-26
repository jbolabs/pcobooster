import { summarizeCandidateHistory } from "@pcobooster/planning-center-models/candidate-frequency";
import { scoreCandidates } from "@pcobooster/planning-center-models/candidate-scoring";
import {
  keepEarlierTeam,
  secondSeatsOf,
  suggestablePeople,
} from "@pcobooster/planning-center-models/lineup-suggestions";
import type {
  EarlierTeam,
  SuggestedLineup,
} from "@pcobooster/planning-center-models/lineup-suggestions";
import {
  seatChoices,
  suggestPlanLineup,
} from "@pcobooster/planning-center-models/second-seats";
import type { PositionSeat } from "@pcobooster/planning-center-models/second-seats";
import type {
  PersonWithAvailability,
  ServiceHistoryItem,
} from "@pcobooster/planning-center-models/types";

export interface PlanOpenSeat extends PositionSeat {
  /** The service time the seat is needed for, when Planning Center says. */
  slotTimePreferenceOptionId: string | null;
}

/** One of several plans being filled together. Seat keys are unique across all of them. */
export interface PlanSeats {
  planId: string;
  /** The plan's sort instant. */
  date: Date;
  seats: readonly PlanOpenSeat[];
}

export type SeatChoices = ReadonlyMap<
  string,
  readonly PersonWithAvailability[]
>;

/**
 * Passes over the plans before settling. The first fills weeks in order, knowing only the ones
 * before; later ones let an early week give someone up to a later one.
 */
const MAX_PASSES = 4;

/** A service they would serve if the lineup is added, as their schedule would show it. */
const suggestedService = (plan: PlanSeats): ServiceHistoryItem => ({
  id: `suggested:${plan.planId}`,
  sourceScheduleId: `suggested:${plan.planId}`,
  planId: plan.planId,
  date: plan.date,
  teamPositionName: "",
  status: "U",
  timeType: "service",
});

/** Each person's suggested services, on every plan but one. */
const servicesElsewhere = (
  plans: readonly PlanSeats[],
  lineup: SuggestedLineup,
  exceptPlanId: string
): Map<string, ServiceHistoryItem[]> => {
  const services = new Map<string, ServiceHistoryItem[]>();
  for (const plan of plans) {
    if (plan.planId === exceptPlanId) {
      continue;
    }
    for (const { key } of plan.seats) {
      const personId = lineup.get(key);
      if (personId !== null && personId !== undefined) {
        const items = services.get(personId) ?? [];
        items.push(suggestedService(plan));
        services.set(personId, items);
      }
    }
  }
  return services;
};

/** A plan's seats with everyone as tired as the rest of the lineup would make them. */
const tiredSeats = (
  plans: readonly PlanSeats[],
  plan: PlanSeats,
  lineup: SuggestedLineup,
  orgTimeZone: string
): PlanOpenSeat[] => {
  const services = servicesElsewhere(plans, lineup, plan.planId);
  return plan.seats.map((seat) => ({
    ...seat,
    people: seat.people.map((person) => {
      const added = services.get(person.id);
      if (added === undefined) {
        return person;
      }
      const busier = {
        ...person,
        ...summarizeCandidateHistory(
          [...(person.serviceHistory ?? []), ...added],
          plan.date,
          orgTimeZone
        ),
      };
      scoreCandidates([busier], plan.date, orgTimeZone, {
        planId: plan.planId,
        slotTimePreferenceOptionId: seat.slotTimePreferenceOptionId,
      });
      return busier;
    }),
  }));
};

/**
 * The people worth suggesting for every seat, best first, as tired as the rest of the lineup
 * would make them.
 */
export const weeksChoices = (
  plans: readonly PlanSeats[],
  lineup: SuggestedLineup,
  orgTimeZone: string
): SeatChoices =>
  new Map(
    plans.flatMap((plan) => [
      ...seatChoices(tiredSeats(plans, plan, lineup, orgTimeZone), plan.planId),
    ])
  );

const sameLineup = (a: SuggestedLineup, b: SuggestedLineup): boolean =>
  a.size === b.size && [...a].every(([key, id]) => b.get(key) === id);

/**
 * Fills several plans together. Each week a person is suggested for makes them more tired in
 * the others, so the work spreads across everyone who can do it, and teammates who keep serving
 * together are split up where it costs no one much rest.
 */
export const suggestWeeks = (
  plans: readonly PlanSeats[],
  orgTimeZone: string
): SuggestedLineup => {
  let lineup: SuggestedLineup = new Map();
  for (let pass = 0; pass < MAX_PASSES; pass += 1) {
    const next = new Map(lineup);
    for (const plan of plans) {
      const suggested = suggestPlanLineup(
        tiredSeats(plans, plan, next, orgTimeZone),
        plan.planId
      );
      for (const [key, personId] of suggested) {
        next.set(key, personId);
      }
    }
    if (sameLineup(lineup, next)) {
      return next;
    }
    lineup = next;
  }
  return lineup;
};

/**
 * Gives each week's seats back to who had them on an earlier plan. Whoever can't is covered by
 * the person least tired by the other weeks, counting everyone who comes back first.
 */
export const repeatWeeks = (
  plans: readonly PlanSeats[],
  earlierTeam: EarlierTeam,
  orgTimeZone: string
): SuggestedLineup => {
  const teamFor = (plan: PlanSeats, lineup: SuggestedLineup) =>
    keepEarlierTeam(
      suggestablePeople(
        tiredSeats(plans, plan, lineup, orgTimeZone),
        plan.planId,
        secondSeatsOf(earlierTeam)
      ),
      earlierTeam
    );
  const lineup = new Map(
    plans.flatMap((plan) =>
      [...teamFor(plan, new Map())].filter(
        ([key, personId]) => earlierTeam.get(key)?.id === personId
      )
    )
  );
  for (const plan of plans) {
    for (const [key, personId] of teamFor(plan, lineup)) {
      lineup.set(key, personId);
    }
  }
  return lineup;
};
