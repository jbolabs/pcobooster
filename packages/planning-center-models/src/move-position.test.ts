import { describe, expect, it } from "vitest";

import { positionsToMoveTo } from "./move-position";
import type { FilledPositionPerson, TeamPosition } from "./types";

const position = (
  id: string,
  name: string,
  rest: Partial<TeamPosition> = {}
): TeamPosition => ({ id, name, teamId: "band", ...rest });

const person = (id: string): FilledPositionPerson => ({
  id,
  personId: id,
  planPersonId: `plan-${id}`,
  name: id,
  status: "confirmed",
  rawStatus: "C",
  notification: null,
});

const band = (positions: TeamPosition[]) => ({
  teamId: "band",
  teamName: "Band",
  positions,
});

describe("positions someone can move to", () => {
  it("offers the team's others by name, with the plan's open spots, and skips any they are on", () => {
    const onPlan = band([
      position("vocals", "Vocals", { filledPeople: [person("avery")] }),
      position("guitar", "Guitar", { neededCount: 2 }),
      position("keys", "Keys", { filledPeople: [person("avery")] }),
    ]);
    const team = band([
      position("guitar", "guitar "),
      position("vocals", "Vocals"),
      position("bass", "Bass"),
    ]);

    expect(
      positionsToMoveTo(onPlan, team, {
        personId: "avery",
        positionId: "vocals",
      })
    ).toStrictEqual([
      { id: "bass", name: "Bass", openCount: 0 },
      { id: "guitar", name: "Guitar", openCount: 2 },
    ]);
  });
});
