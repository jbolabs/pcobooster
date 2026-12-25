import {
  buildWeeksGrid,
  countWeek,
} from "@pcobooster/planning-center-models/weeks-grid";
import { describe, expect, it } from "vitest";

const band = (
  positions: {
    id: string;
    name: string;
    neededCount?: number;
    filledPendingCount?: number;
  }[]
) => ({
  teamId: "band",
  teamName: "Band",
  positions: positions.map((position) => ({ ...position, teamId: "band" })),
});

describe(buildWeeksGrid, () => {
  it("lines a position up across plans even when its id changes", () => {
    const [team] = buildWeeksGrid([
      [band([{ id: "keys", name: "Keys" }])],
      undefined,
      [
        band([
          { id: "needed-position:9", name: "keys " },
          { id: "bass", name: "Bass" },
        ]),
      ],
    ]);

    expect(
      team?.rows.map(({ positionName, cells }) => [
        positionName,
        cells.map((cell) => cell?.id ?? null),
      ])
    ).toStrictEqual([
      ["Bass", [null, null, "bass"]],
      ["Keys", ["keys", null, "needed-position:9"]],
    ]);
  });
});

describe(countWeek, () => {
  it("adds up open slots and people who have not answered", () => {
    expect(
      countWeek([
        band([
          { id: "keys", name: "Keys", neededCount: 2, filledPendingCount: 1 },
          { id: "bass", name: "Bass", filledPendingCount: 3 },
        ]),
      ])
    ).toStrictEqual({ open: 2, pending: 4 });
  });
});
