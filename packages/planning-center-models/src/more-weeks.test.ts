import { personWeek } from "@pcobooster/planning-center-models/more-weeks";
import type {
  FilledPositionPerson,
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const position = (
  id: string,
  name: string,
  details: Partial<TeamPosition> = {}
): TeamPosition => ({ id, name, teamId: "band", ...details });

const band = (...positions: TeamPosition[]): TeamPositionGroup[] => [
  { teamId: "band", teamName: "Band", positions },
];

const filled = (personId: string): FilledPositionPerson => ({
  id: personId,
  personId,
  planPersonId: `pp-${personId}`,
  name: personId,
  status: "confirmed",
  rawStatus: "C",
  notification: null,
});

const declined = (personId: string) => ({
  planPersonId: `pp-${personId}`,
  personId,
  name: personId,
  photoThumbnailUrl: null,
  reason: null,
});

const keys = { name: "Keys", teamId: "band" };

describe("a week for someone who plays keys on another", () => {
  it("finds the open position by name, as its id can differ there", () => {
    const open = position("keys-2", "Keys ", { neededCount: 1 });
    expect(personWeek(band(open), "dakota", keys)).toStrictEqual({
      kind: "open",
      position: open,
    });
  });

  it("is full once somebody else has it", () => {
    expect(
      personWeek(
        band(
          position("keys", "Keys", {
            neededCount: 0,
            filledPeople: [filled("simon")],
          }),
          position("bass", "Bass", { neededCount: 1 })
        ),
        "dakota",
        keys
      )
    ).toStrictEqual({ kind: "full" });
  });

  it("names what they already do that week, even with keys open", () => {
    expect(
      personWeek(
        band(
          position("keys", "Keys", { neededCount: 1 }),
          position("bass", "Bass", { filledPeople: [filled("dakota")] })
        ),
        "dakota",
        keys
      )
    ).toStrictEqual({
      kind: "scheduled",
      positionNames: ["Bass"],
      planPersonId: null,
    });
  });

  it("can take them off a week where keys is all they do", () => {
    expect(
      personWeek(
        band(position("keys", "Keys", { filledPeople: [filled("dakota")] })),
        "dakota",
        keys
      )
    ).toStrictEqual({
      kind: "scheduled",
      positionNames: ["Keys"],
      planPersonId: "pp-dakota",
    });
  });

  it("leaves a week alone where they do something else too", () => {
    expect(
      personWeek(
        band(
          position("keys", "Keys", { filledPeople: [filled("dakota")] }),
          position("bass", "Bass", { filledPeople: [filled("dakota")] })
        ),
        "dakota",
        keys
      )
    ).toStrictEqual({
      kind: "scheduled",
      positionNames: ["Keys", "Bass"],
      planPersonId: null,
    });
  });

  it("doesn’t ask again where they declined", () => {
    expect(
      personWeek(
        band(
          position("keys", "Keys", {
            neededCount: 1,
            declinedPeople: [declined("dakota")],
          })
        ),
        "dakota",
        keys
      )
    ).toStrictEqual({ kind: "declined" });
  });

  it("offers a spot someone else declined", () => {
    expect(
      personWeek(
        band(
          position("keys", "Keys", {
            neededCount: 0,
            declinedPeople: [declined("simon")],
          })
        ),
        "dakota",
        keys
      ).kind
    ).toBe("open");
  });
});
