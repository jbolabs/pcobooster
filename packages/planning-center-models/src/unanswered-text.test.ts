import { unansweredPeople } from "@pcobooster/planning-center-models/people-to-check";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { unansweredText } from "@pcobooster/planning-center-models/unanswered-text";
import { describe, expect, it } from "vitest";

const plan = (planId: string, positionName: string, names: string[]) => ({
  planId,
  groups: [
    {
      teamId: "band",
      teamName: "Band",
      positions: [
        {
          id: positionName,
          name: positionName,
          teamId: "band",
          filledPeople: names.map((name) => ({
            id: name,
            planPersonId: `${planId}-${name}`,
            personId: name,
            name,
            status: "pending" as const,
            rawStatus: "U" as const,
            notification: null,
          })),
        },
      ],
    },
  ] satisfies TeamPositionGroup[],
});

describe(unansweredText, () => {
  it("gives each person one line with every date to answer", () => {
    const { asked } = unansweredPeople([
      plan("3rd", "Keys", ["Ana", "Ben"]),
      plan("10th", "Drums", ["Ana"]),
    ]);

    expect(
      unansweredText(asked, (planId) =>
        planId === "3rd" ? "Sun, Jan 3" : "Sun, Jan 10"
      )
    ).toBe(
      "Ana: Sun, Jan 3 (Keys), Sun, Jan 10 (Drums)\nBen: Sun, Jan 3 (Keys)"
    );
  });
});
