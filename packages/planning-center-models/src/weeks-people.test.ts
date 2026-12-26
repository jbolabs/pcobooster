import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import {
  buildWeeksPeople,
  keepOrder,
} from "@pcobooster/planning-center-models/weeks-people";
import { describe, expect, it } from "vitest";

const member = (id: string, name: string) => ({
  id,
  name,
  initials: "",
  photoThumbnailUrl: null,
});

const filled = (personId: string, name: string, rawStatus = "C") => ({
  id: `${personId}-row`,
  planPersonId: `${personId}-plan-person`,
  personId,
  name,
  rawStatus,
  status: "confirmed" as const,
  notification: null,
});

const group = (
  teamId: string,
  positionName: string,
  position: Pick<
    TeamPositionGroup["positions"][number],
    "declinedPeople" | "filledPeople"
  >
): TeamPositionGroup => ({
  teamId,
  teamName: teamId === "band" ? "Band" : "Hosts",
  positions: [{ id: positionName, name: positionName, teamId, ...position }],
});

describe(buildWeeksPeople, () => {
  it("puts whoever serves most weeks first and keeps members who serve none", () => {
    const rows = buildWeeksPeople(
      "band",
      [
        [group("band", "Keys", { filledPeople: [filled("ana", "Ana")] })],
        [
          group("band", "Keys", { filledPeople: [filled("ben", "Ben")] }),
          group("hosts", "Greeter", { filledPeople: [filled("ana", "Ana")] }),
        ],
        undefined,
      ],
      [member("cal", "Cal"), member("ben", "Ben")]
    );

    expect(
      rows.map(({ person, served, cells }) => [
        person.name,
        served,
        cells.map(({ assignments }) =>
          assignments.map(({ position, onTeam }) => [position.name, onTeam])
        ),
      ])
    ).toStrictEqual([
      ["Ana", 2, [[["Keys", true]], [["Greeter", false]], []]],
      ["Ben", 1, [[], [["Keys", true]], []]],
      ["Cal", 0, [[], [], []]],
    ]);
  });

  it("counts a decline as a week off, and drops it once they are back on the team", () => {
    const declined = {
      planPersonId: "p",
      personId: "ana",
      name: "Ana",
      photoThumbnailUrl: null,
      reason: null,
    };
    const [ana] = buildWeeksPeople(
      "band",
      [
        [group("band", "Keys", { declinedPeople: [declined] })],
        [
          group("band", "Keys", { declinedPeople: [declined] }),
          group("band", "Bass", { filledPeople: [filled("ana", "Ana")] }),
        ],
        [group("band", "Keys", { filledPeople: [filled("ana", "Ana", "D")] })],
      ],
      []
    );

    expect(ana?.served).toBe(1);
    expect(ana?.cells.map((cell) => cell.declined)).toStrictEqual([
      true,
      false,
      false,
    ]);
  });
});

describe(keepOrder, () => {
  it("keeps people where they were when one starts serving more, with new people last", () => {
    const rows = buildWeeksPeople(
      "band",
      [[group("band", "Keys", { filledPeople: [filled("cal", "Cal")] })]],
      [member("ana", "Ana"), member("ben", "Ben"), member("dee", "Dee")]
    );
    const names = (order: readonly string[] | null) =>
      keepOrder(rows, order).map(({ person }) => person.name);
    expect(names(["ana", "ben", "cal"])).toStrictEqual([
      "Ana",
      "Ben",
      "Cal",
      "Dee",
    ]);
    expect(names(null)).toStrictEqual(["Cal", "Ana", "Ben", "Dee"]);
  });
});
