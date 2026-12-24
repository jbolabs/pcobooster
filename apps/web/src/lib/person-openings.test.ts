import type {
  FilledPositionPerson,
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

import { openingsFor } from "./person-openings";

const position = (
  id: string,
  details: Partial<TeamPosition> = {}
): TeamPosition => ({ id, name: id, teamId: "band", ...details });

const band = (...positions: TeamPosition[]): TeamPositionGroup[] => [
  { teamId: "band", teamName: "Band", positions },
];

const dakota: FilledPositionPerson = {
  id: "dakota",
  personId: "dakota",
  planPersonId: "pp-1",
  name: "Dakota Bennett",
  status: "confirmed",
  rawStatus: "C",
  notification: null,
};

const plays = new Set(["keys", "bass"]);

const names = (groups: TeamPositionGroup[]) =>
  openingsFor(groups, "dakota", plays).map(({ name }) => name);

describe("positions someone could take on a plan", () => {
  it("lists only open positions they are on the roster for", () => {
    expect(
      names(
        band(
          position("keys", { neededCount: 1 }),
          position("bass", { neededCount: 0 }),
          position("drums", { neededCount: 1 })
        )
      )
    ).toStrictEqual(["keys"]);
  });

  it("counts a decline nobody has covered as open", () => {
    expect(
      names(
        band(
          position("bass", {
            neededCount: 0,
            declinedPeople: [
              {
                planPersonId: "pp-2",
                personId: "simon",
                name: "Simon Adeyemi",
                photoThumbnailUrl: null,
                reason: null,
              },
            ],
          })
        )
      )
    ).toStrictEqual(["bass"]);
  });

  it("offers nothing on a plan they already serve on, and offers it to others", () => {
    const groups = band(
      position("keys", { neededCount: 1 }),
      position("bass", { filledPeople: [dakota] })
    );
    expect({
      dakota: names(groups),
      simon: openingsFor(groups, "simon", plays).map(({ name }) => name),
    }).toStrictEqual({ dakota: [], simon: ["keys"] });
  });
});
