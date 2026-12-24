import { scoreSchedulingPreferences } from "@pcobooster/planning-center-models/scheduling-preferences";
import type { SchedulingPreferenceContext } from "@pcobooster/planning-center-models/scheduling-preferences";
import {
  describeTiredness,
  measureTiredness,
  tirednessDaysAround,
} from "@pcobooster/planning-center-models/tiredness";
import type { PersonWithAvailability } from "@pcobooster/planning-center-models/types";

/** The selected plan and slot, for scoring against Planning Center scheduling preferences. */
export type ScoringSlot = Omit<
  SchedulingPreferenceContext,
  "referenceDate" | "orgTimeZone"
>;

/**
 * Sets each person's tiredness and the ranking it leads to: the least tired rank highest,
 * lowered where the plan goes against what the person told Planning Center. Both are absolute,
 * so they compare across positions.
 */
export const scoreCandidates = (
  people: PersonWithAvailability[],
  referenceDate: Date,
  orgTimeZone: string,
  slot: ScoringSlot = {}
): void => {
  for (const person of people) {
    const history = person.serviceHistory ?? [];
    const context = { ...slot, referenceDate, orgTimeZone };
    const days = tirednessDaysAround(history, context);
    const preferences = person.schedulingPreferences
      ? scoreSchedulingPreferences(
          person.schedulingPreferences,
          history,
          context
        )
      : { penalty: 0, reasoning: [] };
    person.tiredness = measureTiredness(days);
    person.recommendationScore = 100 - person.tiredness - preferences.penalty;
    person.recommendationReasoning = [
      ...describeTiredness(days),
      ...preferences.reasoning,
    ];
  }
};

const lastServedAt = ({ frequency }: PersonWithAvailability): number =>
  frequency?.lastServedDate?.getTime() ?? 0;

/**
 * Best to ask first; ties go to whoever served longest ago, then by name. By name alone until
 * scores exist, so history arriving early doesn't reshuffle the list.
 */
export const compareByRecommendation = (
  a: PersonWithAvailability,
  b: PersonWithAvailability
): number => {
  const byName = a.fullName.localeCompare(b.fullName);
  if (
    a.recommendationScore === undefined ||
    b.recommendationScore === undefined
  ) {
    return byName;
  }
  return (
    b.recommendationScore - a.recommendationScore ||
    lastServedAt(a) - lastServedAt(b) ||
    byName
  );
};

const selectionGroup = (person: PersonWithAvailability): number => {
  if (person.isConfirmedForSelectedPlanPosition === true) {
    return 0;
  }
  if (person.isScheduledForSelectedPlanPosition === true) {
    return 1;
  }
  return person.isBlockedForDate === true ? 3 : 2;
};

export const sortPeopleForSelection = (people: PersonWithAvailability[]) => {
  people.sort(
    (a, b) =>
      selectionGroup(a) - selectionGroup(b) || compareByRecommendation(a, b)
  );
};
