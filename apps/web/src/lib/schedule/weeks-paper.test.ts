import type { TeamPosition } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

import { buildWeeksPaper } from "@/lib/schedule/weeks-paper";

const person = (name: string, rawStatus: string) => ({
  id: name,
  planPersonId: `${name}-row`,
  personId: name,
  name,
  rawStatus,
  status: rawStatus === "C" ? ("confirmed" as const) : ("pending" as const),
  notification: null,
});

const band = (...positions: Omit<TeamPosition, "id" | "teamId">[]) => ({
  teamId: "band",
  teamName: "Band",
  positions: positions.map((position) => ({
    ...position,
    id: position.name,
    teamId: "band",
  })),
});

const weeks = [
  [
    band(
      {
        name: "Keys",
        filledPeople: [person("Zoe", "C"), person("Ana", "D")],
        neededCount: 2,
      },
      { name: "Drums", filledPeople: [person("Ana", "U")] },
      { name: "Cello" }
    ),
  ],
  [band({ name: "Keys", filledPeople: [person("Ana", "C")] })],
];

const lines = (view: "people" | "positions") =>
  buildWeeksPaper(view, weeks).map(({ name, rows }) => [
    name,
    rows.map(({ label, cells }) => [
      label,
      ...cells.map(({ entries, open }) => [
        ...entries.map(({ text, confirmed }) =>
          confirmed ? text : `${text}?`
        ),
        ...Array.from({ length: open }, () => "____"),
      ]),
    ]),
  ]);

describe(buildWeeksPaper, () => {
  it("lists who fills each position, with a line per open spot and no declines", () => {
    expect(lines("positions")).toStrictEqual([
      [
        "Band",
        [
          ["Drums", ["Ana?"], []],
          ["Keys", ["Zoe", "____", "____"], ["Ana"]],
        ],
      ],
    ]);
  });

  it("lists people by name with where they serve", () => {
    expect(lines("people")).toStrictEqual([
      [
        "Band",
        [
          ["Ana", ["Drums?"], ["Keys"]],
          ["Zoe", ["Keys"], []],
        ],
      ],
    ]);
  });
});
