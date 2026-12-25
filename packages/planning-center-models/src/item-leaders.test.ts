import { itemLeaders } from "@pcobooster/planning-center-models/item-leaders";
import type {
  FilledPositionPerson,
  PlanItem,
  PlanItemLeader,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const songLedBy = (...leaders: PlanItemLeader[]): PlanItem => ({
  id: "song",
  title: "Way Maker",
  itemType: "song",
  sequence: 1,
  servicePosition: "during",
  length: null,
  description: "",
  htmlDetails: "",
  customArrangementSequence: [],
  song: null,
  arrangement: null,
  key: null,
  layout: null,
  leaders,
});

const scheduled = (personId: string, name: string): FilledPositionPerson => ({
  id: personId,
  planPersonId: `plan-${personId}`,
  personId,
  name,
  status: "confirmed",
  rawStatus: "C",
  notification: null,
});

const band: TeamPositionGroup = {
  teamId: "band",
  teamName: "Band",
  positions: [
    {
      id: "lead",
      name: "Worship Leader",
      teamId: "band",
      filledPeople: [scheduled("sam", "Sam Rivera")],
    },
    {
      id: "vocals",
      name: "Vocals",
      teamId: "band",
      filledPeople: [scheduled("ada", "Ada Park"), scheduled("lee", "Lee Cho")],
      declinedPeople: [
        {
          planPersonId: "plan-kim",
          personId: "kim",
          name: "Kim Diaz",
          photoThumbnailUrl: null,
          reason: null,
        },
      ],
    },
    { id: "choir", name: "Choir Director", teamId: "band", neededCount: 1 },
  ],
};

describe(itemLeaders, () => {
  it("names the people assigned to lead, in order", () => {
    expect(
      itemLeaders(
        songLedBy({ kind: "person", id: "lee" }, { kind: "person", id: "sam" }),
        [band]
      )
    ).toStrictEqual([
      { name: "Lee Cho", status: "scheduled" },
      { name: "Sam Rivera", status: "scheduled" },
    ]);
  });

  it("names everyone scheduled in a position that leads", () => {
    expect(
      itemLeaders(songLedBy({ kind: "position", id: "vocals" }), [band])
    ).toStrictEqual([
      { name: "Ada Park", status: "scheduled" },
      { name: "Lee Cho", status: "scheduled" },
    ]);
  });

  it("names the position while nobody is in it", () => {
    expect(
      itemLeaders(songLedBy({ kind: "position", id: "choir" }), [band])
    ).toStrictEqual([{ name: "Choir Director", status: "open" }]);
  });

  it("says when the leader declined or is no longer on the plan", () => {
    expect(
      itemLeaders(
        songLedBy(
          { kind: "person", id: "kim" },
          { kind: "person", id: "gone" }
        ),
        [band]
      )
    ).toStrictEqual([
      { name: "Kim Diaz", status: "declined" },
      { name: null, status: "away" },
    ]);
  });

  it("lists someone once when both they and their position lead", () => {
    expect(
      itemLeaders(
        songLedBy(
          { kind: "person", id: "sam" },
          { kind: "position", id: "lead" }
        ),
        [band]
      )
    ).toStrictEqual([{ name: "Sam Rivera", status: "scheduled" }]);
  });
});
