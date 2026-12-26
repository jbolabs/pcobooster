import {
  itemLeaders,
  leaderChoices,
  withLeader,
} from "@pcobooster/planning-center-models/item-leaders";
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

const wayMaker = {
  id: "way-maker",
  title: "Way Maker",
  author: "",
  themes: "",
  lastScheduledAt: null,
};
const day: TeamPositionGroup[] = [
  {
    teamId: "tech",
    teamName: "Production",
    positions: [
      {
        id: "sound",
        name: "Sound",
        teamId: "tech",
        filledPeople: [
          scheduled("ada", "Ada Park"),
          scheduled("joe", "Joe Ito"),
        ],
      },
    ],
  },
  band,
];

const shown = (item: PlanItem) => {
  const { likely, others } = leaderChoices(item, day);
  const row = ({ name, position, leads }: (typeof likely)[number]) =>
    `${name ?? "someone away"}, ${position ?? "no position"}${leads ? ", leads" : ""}`;
  return { likely: likely.map(row), others: others.map(row) };
};

describe(leaderChoices, () => {
  it("offers a song to whoever leads or sings first, and each person once", () => {
    expect(
      shown({ ...songLedBy({ kind: "person", id: "lee" }), song: wayMaker })
    ).toStrictEqual({
      likely: [
        "Sam Rivera, Worship Leader",
        "Ada Park, Vocals",
        "Lee Cho, Vocals, leads",
      ],
      others: ["Joe Ito, Sound"],
    });
  });

  it("puts the worship leader ahead of the singers", () => {
    const [team] = [band].map((group) => ({
      ...group,
      positions: group.positions.toReversed(),
    }));

    expect(
      leaderChoices(
        { ...songLedBy(), song: wayMaker },
        team === undefined ? [] : [team]
      ).likely.map(({ name }) => name)
    ).toStrictEqual(["Sam Rivera", "Ada Park", "Lee Cho"]);
  });

  it("offers anything else to everyone alike", () => {
    expect(shown(songLedBy())).toStrictEqual({
      likely: [
        "Ada Park, Sound",
        "Joe Ito, Sound",
        "Sam Rivera, Worship Leader",
        "Lee Cho, Vocals",
      ],
      others: [],
    });
  });

  it("ends with leaders who can't, so they can be taken off", () => {
    const { likely } = leaderChoices(
      {
        ...songLedBy(
          { kind: "person", id: "gone" },
          { kind: "person", id: "kim" },
          { kind: "position", id: "choir" }
        ),
        song: wayMaker,
      },
      day
    );

    expect(
      likely.slice(-3).map(({ name, status }) => [name, status])
    ).toStrictEqual([
      [null, "away"],
      ["Kim Diaz", "declined"],
      ["Choir Director", "open"],
    ]);
  });
});

describe(withLeader, () => {
  const sam = { kind: "person", id: "sam" } as const;
  const lee = { kind: "person", id: "lee" } as const;

  it("adds a leader once and leaves the others", () => {
    expect(withLeader(songLedBy(lee, sam), sam, true).leaders).toStrictEqual([
      lee,
      sam,
    ]);
  });

  it("takes one leader off and leaves the others", () => {
    expect(withLeader(songLedBy(lee, sam), sam, false).leaders).toStrictEqual([
      lee,
    ]);
  });
});
