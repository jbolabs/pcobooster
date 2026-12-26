import { describe, expect, it } from "vitest";

import type { PaperTeam } from "@/lib/schedule/weeks-paper";
import { weeksText } from "@/lib/schedule/weeks-text";

const DATES = ["Sun, Jan 3", "Sun, Jan 10"];

const cell = (names: string[], open = 0) => ({
  entries: names.map((name) => ({
    key: name,
    text: name.replace("?", ""),
    confirmed: !name.endsWith("?"),
  })),
  open,
});

const team = (
  name: string,
  rows: Record<string, ReturnType<typeof cell>[]>
): PaperTeam => ({
  id: name,
  name,
  rows: Object.entries(rows).map(([label, cells]) => ({
    key: label,
    label,
    cells,
  })),
});

const band = team("Band", {
  Drums: [cell(["Ana?"]), cell([])],
  Keys: [cell(["Zoe"], 2), cell([], 1)],
});

describe(weeksText, () => {
  it("lists one team by date, leaving out positions a week doesn’t have", () => {
    expect(weeksText("positions", [band], DATES)).toBe(
      `Band

Sun, Jan 3
Drums: Ana?
Keys: Zoe, 2 open

Sun, Jan 10
Keys: open`
    );
  });

  it("names the teams under each date when there are several", () => {
    const vocals = team("Vocals", { Alto: [cell(["Ben"]), cell([])] });
    expect(weeksText("positions", [band, vocals], DATES)).toBe(
      `Sun, Jan 3

Band
Drums: Ana?
Keys: Zoe, 2 open

Vocals
Alto: Ben

Sun, Jan 10

Band
Keys: open`
    );
  });

  it("gives each person a line with their dates in the People view", () => {
    const people = team("Band", {
      Ana: [cell(["Drums?", "Alto, Vocals"]), cell([])],
      Zoe: [cell(["Keys"]), cell(["Keys?"])],
    });
    expect(weeksText("people", [people], DATES)).toBe(
      `Band
Ana: Sun, Jan 3 (Drums? and Alto, Vocals)
Zoe: Sun, Jan 3 (Keys), Sun, Jan 10 (Keys?)`
    );
  });
});
