import type { UnansweredPerson } from "@pcobooster/planning-center-models/people-to-check";

/** One line for each person: "Eden Brooks: Sun, Jan 3 (Keys), Sun, Jan 10 (Keys)". */
export const unansweredText = (
  people: readonly UnansweredPerson[],
  dateLabelOf: (planId: string) => string
): string =>
  people
    .map(
      ({ person, requests }) =>
        `${person.name}: ${requests
          .map(({ planId, position }) =>
            `${dateLabelOf(planId)} (${position.name})`.trim()
          )
          .join(", ")}`
    )
    .join("\n");
