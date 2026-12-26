import {
  compareLeaders,
  keyChangeLabel,
  keysStartTicked,
  ledSongsOf,
  mayLeadSongs,
  positionForAnyService,
  songsToLead,
} from "@pcobooster/planning-center-models/plan-leaders";
import type {
  KeyOption,
  PlanItem,
  SongOptionSet,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const keyOf = (startingKey: string, name = ""): KeyOption => ({
  id: `${startingKey}:${name}`,
  name,
  startingKey,
  endingKey: startingKey,
});

/** A key the song goes up from, as Planning Center gives "G to A". */
const rising = (startingKey: string, endingKey: string): KeyOption => ({
  ...keyOf(startingKey),
  endingKey,
});

const songIn = (title: string, key: string | null): PlanItem => ({
  id: `item-${title}`,
  title,
  itemType: "song",
  sequence: 1,
  servicePosition: "during",
  length: 300,
  description: "",
  htmlDetails: "",
  customArrangementSequence: [],
  song: { id: title, title, author: "", themes: "", lastScheduledAt: null },
  arrangement: {
    id: `arrangement-${title}`,
    name: "Default",
    sequence: [],
    length: null,
    bpm: null,
    meter: null,
    archivedAt: null,
  },
  key: key === null ? null : keyOf(key),
  layout: null,
});

const header = (title: string): PlanItem => ({
  ...songIn(title, null),
  itemType: "header",
  song: null,
  arrangement: null,
});

const optionsWith = (
  title: string,
  keys: readonly KeyOption[]
): [string, SongOptionSet] => [
  title,
  {
    song: {
      id: title,
      title,
      author: "",
      themes: "",
      lastScheduledAt: null,
      hidden: false,
    },
    arrangements: [
      {
        id: `arrangement-${title}`,
        name: "Default",
        sequence: [],
        length: null,
        bpm: null,
        meter: null,
        archived: false,
        keys: [...keys],
      },
    ],
    layouts: [],
    currentLayout: null,
    suggestedArrangementId: null,
    suggestedKeyId: null,
    suggestedLayoutId: null,
    layoutMode: "unavailable",
  },
];

const sam = { id: "sam", firstName: "Sam", lastName: "Rivera" };
const otherSam = { id: "other", firstName: "Sam", lastName: "Lee" };
const now = new Date("2026-06-10T00:00:00Z");
const leading = (planId: string, positionName = "Worship Leader") => ({
  planId,
  teamName: "Vocals",
  positionName,
});
const play = (planId: string, day: string, startingKey: string) => ({
  planId,
  sortDate: new Date(`${day}T17:00:00Z`),
  startingKey,
});

const summaryOf = (
  overrides: Partial<Parameters<typeof ledSongsOf>[0]>
): string[] | undefined =>
  ledSongsOf({
    songs: songsToLead([songIn("Grace", "A")]),
    person: sam,
    candidates: [sam],
    position: { name: "Worship Leader", teamName: "Vocals" },
    pastPositions: [leading("may")],
    plays: new Map([["Grace", [play("may", "2026-05-03", "G")]]]),
    options: new Map([optionsWith("Grace", [keyOf("A"), keyOf("G")])]),
    orderOf: () => [{ songId: "Grace", half: null }],
    now,
    ...overrides,
  })?.map(({ item, led, change, missingKey }) =>
    [
      item.title,
      led ? "led" : "not led",
      change === null ? null : `${change.from ?? "none"} to ${change.to}`,
      missingKey === null ? null : `no ${missingKey}`,
    ]
      .filter((part) => part !== null)
      .join(", ")
  );

describe("who could lead a plan’s songs", () => {
  it("changes a song to the key they last led it in", () => {
    expect(
      summaryOf({
        pastPositions: [leading("march"), leading("may")],
        plays: new Map([
          [
            "Grace",
            [play("march", "2026-03-01", "E"), play("may", "2026-05-03", "G")],
          ],
        ]),
      })
    ).toStrictEqual(["Grace, led, A to G"]);
  });

  it("counts only this position, on plans that are over", () => {
    expect(
      summaryOf({ pastPositions: [leading("may", "Alto")] })
    ).toStrictEqual(["Grace, not led"]);
    expect(
      summaryOf({
        plays: new Map([["Grace", [play("may", "2026-06-14", "G")]]]),
      })
    ).toStrictEqual(["Grace, not led"]);
  });

  it.each([
    ["Leader-Am", "Leader-Pm"],
    ["Alto - PM", "Alto - AM"],
    ["Leader (Morning)", "Leader evening"],
    ["Leader", "Leader A.M."],
  ])("counts a past %s for %s", (past, open) => {
    expect(
      summaryOf({
        position: { name: open, teamName: "Vocals" },
        pastPositions: [leading("may", past)],
      })
    ).toStrictEqual(["Grace, led, A to G"]);
  });

  it("goes by the last time it was at the service they led", () => {
    const seats = {
      pastPositions: [
        leading("march", "Worship Leader PM"),
        leading("may", "Worship Leader PM"),
      ],
      plays: new Map([
        [
          "Grace",
          [play("march", "2026-03-01", "E"), play("may", "2026-05-03", "G")],
        ],
      ]),
      options: new Map([
        optionsWith("Grace", [keyOf("A"), keyOf("G"), keyOf("E")]),
      ]),
    };
    expect([
      summaryOf({
        ...seats,
        orderOf: (planId) => [
          { songId: "Grace", half: planId === "may" ? "am" : "pm" },
        ],
      }),
      summaryOf({ ...seats, orderOf: () => [{ songId: "Grace", half: "am" }] }),
      summaryOf({ ...seats, orderOf: () => {} }),
    ]).toStrictEqual([["Grace, led, A to E"], ["Grace, not led"], undefined]);
  });

  it("keeps different positions of one service apart", () => {
    expect(
      summaryOf({
        position: { name: "Leader-Am", teamName: "Vocals" },
        pastPositions: [leading("may", "Alto-Am")],
      })
    ).toStrictEqual(["Grace, not led"]);
  });

  it.each([
    ["Leader-Am", "Leader"],
    ["Worship Leader", "Worship Leader"],
    ["Steam", "Steam"],
    ["Evening", "Evening"],
  ])("calls %s %s", (name, expected) => {
    expect(positionForAnyService(name)).toBe(expected);
  });

  it("prefers a key that carries their name to the one they last led in", () => {
    expect(
      summaryOf({
        options: new Map([
          optionsWith("Grace", [keyOf("G"), keyOf("Bb", "Bb: Sam")]),
        ]),
      })
    ).toStrictEqual(["Grace, led, A to Bb"]);
  });

  it("ignores a name that two people share, unless it says which", () => {
    const candidates = [sam, otherSam];
    expect(
      summaryOf({
        candidates,
        options: new Map([
          optionsWith("Grace", [keyOf("G"), keyOf("Bb", "Sam’s key")]),
        ]),
      })
    ).toStrictEqual(["Grace, led, A to G"]);
    expect(
      summaryOf({
        candidates,
        options: new Map([
          optionsWith("Grace", [
            keyOf("C", "Sam L"),
            keyOf("Bb", "Sam Rivera"),
          ]),
        ]),
      })
    ).toStrictEqual(["Grace, led, A to Bb"]);
  });

  it("leaves a song alone when it is in their key under another name", () => {
    expect(
      summaryOf({
        songs: songsToLead([songIn("Grace", "A#")]),
        plays: new Map([["Grace", [play("may", "2026-05-03", "Bb")]]]),
        options: new Map([optionsWith("Grace", [keyOf("Bb")])]),
      })
    ).toStrictEqual(["Grace, led"]);
  });

  it("says when their key isn’t one the arrangement has", () => {
    expect(
      summaryOf({ options: new Map([optionsWith("Grace", [keyOf("A")])]) })
    ).toStrictEqual(["Grace, led, no G"]);
  });

  it("gives a song without a key theirs", () => {
    expect(
      summaryOf({ songs: songsToLead([songIn("Grace", null)]) })
    ).toStrictEqual(["Grace, led, none to G"]);
  });

  it("says a change by the keys songs start in, also for one that rises", () => {
    const key = rising("G", "A");
    const [, { arrangements }] = optionsWith("Doors", [key]);
    expect(
      arrangements.map((arrangement) =>
        keyChangeLabel(
          { ...songIn("Doors", "A"), key: rising("A", "B") },
          { arrangement, key, from: "A to B", to: "G to A" }
        )
      )
    ).toStrictEqual(["A to G"]);
  });

  it("leaves out songs kept in reserve", () => {
    const items = [
      songIn("Grace", "A"),
      header("Backup"),
      songIn("Mercy", "D"),
    ].map((item, index) => ({ ...item, sequence: index + 1 }));
    expect(songsToLead(items).map(({ songId }) => songId)).toStrictEqual([
      "Grace",
    ]);
  });

  it("puts whoever led the most first, then the less tired", () => {
    const people = [
      { name: "tired", led: 4, tiredness: 80 },
      { name: "new", led: 0, tiredness: 0 },
      { name: "rested", led: 4, tiredness: 10 },
    ];
    expect(
      people.toSorted(compareLeaders).map(({ name }) => name)
    ).toStrictEqual(["rested", "tired", "new"]);
  });

  it.each([
    ["Worship Leader", "Band", true],
    ["WL", "Band", true],
    ["Vocal 1", "Worship", true],
    ["Lead Guitar", "Band", false],
    ["Leadership host", "Hospitality", false],
    ["Drums", "Band", false],
  ])("%s on %s may lead songs: %s", (position, team, expected) => {
    expect(mayLeadSongs(position, team)).toBe(expected);
  });

  it.each([
    [1, 1, false],
    [2, 1, true],
    [9, 2, false],
  ])(
    "%i days ahead with %i services, keys start ticked: %s",
    (daysAhead, serviceCount, expected) => {
      expect(keysStartTicked({ daysAhead, serviceCount })).toBe(expected);
    }
  );
});
