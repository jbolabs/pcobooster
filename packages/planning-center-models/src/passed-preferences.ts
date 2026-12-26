/** How often people asked to serve, held against the weeks they are already scheduled. */
import { preferenceConflicts } from "@pcobooster/planning-center-models/ranking-reasons";
import { scoreSchedulingPreferences } from "@pcobooster/planning-center-models/scheduling-preferences";

/** What someone told Planning Center about one position. */
export interface PositionPreference {
  /** Such as "Every other week". */
  readonly schedulePreference: string | null;
  /** Weeks of the month (1 to 5) they picked; empty unless they chose weeks. */
  readonly preferredWeeks: readonly number[];
}

/** A week someone serves, and what they asked for in the position they have then. */
export interface ServingWeek {
  readonly planId: string;
  readonly date: Date;
  readonly preferences: readonly PositionPreference[];
}

/**
 * The preferences someone's coming weeks go against, once each: "Prefers every other week". Only
 * the weeks given count, so one that breaks a preference with an earlier plan is not noticed.
 */
export const passedPreferences = (
  weeks: readonly ServingWeek[],
  orgTimeZone: string
): string[] => {
  const history = weeks.map(({ planId, date }) => ({
    id: planId,
    sourceScheduleId: planId,
    planId,
    date,
    teamPositionName: "",
    status: "confirmed",
  }));
  const passed = weeks.flatMap(({ planId, date, preferences }) =>
    preferences.flatMap(({ schedulePreference, preferredWeeks }) =>
      preferenceConflicts(
        scoreSchedulingPreferences(
          {
            schedulePreference,
            preferredWeeks: [...preferredWeeks],
            timePreferenceOptionIds: [],
            maxPlansPerDay: null,
            maxPlansPerMonth: null,
          },
          history,
          { referenceDate: date, orgTimeZone, planId }
        ).reasoning
      )
    )
  );
  return [...new Set(passed)];
};
