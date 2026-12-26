import {
  briefClockLabel,
  briefOrder,
  briefStartLabel,
  briefTeams,
  briefText,
  briefTimes,
} from "@pcobooster/planning-center-models/plan-brief";
import type {
  PlanItem,
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const item = (id: string, fields: Partial<PlanItem>): PlanItem => ({
  id,
  title: id,
  itemType: "item",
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
  ...fields,
});

const time = (fields: Partial<PlanTime>): PlanTime => ({
  id: "t1",
  name: "",
  startsAt: new Date("2026-12-27T18:00:00Z"),
  endsAt: null,
  timeType: "service",
  teamReminders: [],
  assignedTeamIds: [],
  assignedPositionIds: [],
  splitTeamRehearsalAssignmentIds: [],
  ...fields,
});

const song = (id: string, key: string, fields: Partial<PlanItem>) =>
  item(id, {
    itemType: "song",
    key: { id: `${id}-key`, name: key, startingKey: key, endingKey: null },
    ...fields,
  });

const band: TeamPositionGroup = {
  teamId: "band",
  teamName: "Band",
  positions: [
    {
      id: "keys",
      name: "Keys",
      teamId: "band",
      neededCount: 0,
      filledPeople: [
        {
          id: "p1",
          planPersonId: "pp1",
          name: "Ana Ruiz",
          status: "pending",
          rawStatus: "U",
          notification: null,
        },
      ],
    },
    { id: "drums", name: "Drums", teamId: "band", neededCount: 1 },
    { id: "bass", name: "Bass", teamId: "band", neededCount: 0 },
  ],
};

const clockOf = (items: PlanItem[], times: PlanTime[]) =>
  briefOrder(items, times).map(({ id, startsAt }) => [
    id,
    startsAt?.toISOString().slice(11, 19) ?? null,
  ]);

const arranged = (length: number | null) => ({
  archivedAt: null,
  id: "a1",
  name: "Live",
  length,
  sequence: [],
  bpm: null,
  meter: null,
});

describe("the order's clock", () => {
  it("counts back to items before the first service and on through the rest", () => {
    expect(
      clockOf(
        [
          item("closing", {
            sequence: 6,
            servicePosition: "post",
            length: 60,
          }),
          item("countdown", {
            sequence: 1,
            servicePosition: "pre",
            length: 300,
          }),
          item("worship", { sequence: 2, itemType: "header" }),
          song("opener", "G", { sequence: 3, length: 270 }),
          item("lights", { sequence: 4, length: 0 }),
          item("welcome", { sequence: 5, length: 120 }),
        ],
        [
          time({ id: "second", startsAt: new Date("2026-12-27T20:00:00Z") }),
          time({}),
          time({
            id: "rehearsal",
            timeType: "rehearsal",
            startsAt: new Date("2026-12-27T16:00:00Z"),
          }),
        ]
      )
    ).toStrictEqual([
      ["countdown", "17:55:00"],
      ["worship", null],
      ["opener", "18:00:00"],
      ["lights", "18:04:30"],
      ["welcome", "18:04:30"],
      ["closing", "18:06:30"],
    ]);
  });

  it("stops at a song without a length rather than guess what follows", () => {
    expect(
      clockOf(
        [
          song("opener", "G", { sequence: 1 }),
          item("welcome", { sequence: 2, length: 120 }),
        ],
        [time({})]
      )
    ).toStrictEqual([
      ["opener", "18:00:00"],
      ["welcome", null],
    ]);
  });
});

describe("the clock when lengths are missing", () => {
  const start = [time({})];

  it("guesses by the arrangement, then the plan's other songs, and says so", () => {
    const labels = briefOrder(
      [
        song("opener", "G", { sequence: 1, length: 300 }),
        song("next", "D", { sequence: 2 }),
        song("third", "D", { sequence: 3, arrangement: arranged(240) }),
        song("last", "C", { sequence: 4, length: 420 }),
        item("welcome", { sequence: 5, length: 60 }),
      ],
      start
    ).map((entry) => briefStartLabel(entry, "America/Los_Angeles"));
    expect(labels).toStrictEqual([
      "10:00 AM",
      "10:05 AM",
      "~10:11 AM",
      "~10:15 AM",
      "~10:22 AM",
    ]);
  });

  it("stops at an unplanned item when most of them have no length", () => {
    expect(
      clockOf(
        [
          item("promo", { sequence: 1, length: 300 }),
          item("hosts", { sequence: 2, length: 0 }),
          item("message", { sequence: 3, length: 0 }),
          item("closing", { sequence: 4, length: 0 }),
        ],
        start
      )
    ).toStrictEqual([
      ["promo", "18:00:00"],
      ["hosts", "18:05:00"],
      ["message", null],
      ["closing", null],
    ]);
  });

  it("gives no time to a song kept aside as a backup", () => {
    expect(
      clockOf(
        [
          song("opener", "G", { sequence: 1, length: 300 }),
          item("Backup", { sequence: 2, itemType: "header" }),
          song("spare", "D", { sequence: 3, length: 240 }),
          item("Close", { sequence: 4, itemType: "header" }),
          item("closing", { sequence: 5, length: 60 }),
        ],
        start
      )
    ).toStrictEqual([
      ["opener", "18:00:00"],
      ["Backup", null],
      ["spare", null],
      ["Close", null],
      ["closing", "18:05:00"],
    ]);
  });

  it("gives a warm-up no time, so the service still starts on time", () => {
    expect(
      clockOf(
        [
          item("Vocal warm-up", { sequence: 1, itemType: "song" }),
          item("Morning", { sequence: 2, itemType: "header" }),
          item("prayer", { sequence: 3, length: 300 }),
          song("opener", "G", { sequence: 4, length: 240 }),
        ],
        start
      )
    ).toStrictEqual([
      ["Vocal warm-up", null],
      ["Morning", null],
      ["prayer", "18:00:00"],
      ["opener", "18:05:00"],
    ]);
  });
});

describe("the clock of an order with two services", () => {
  const order = [
    item("Morning Service", { sequence: 1, itemType: "header" }),
    song("opener", "G", { sequence: 2, length: 300 }),
    item("sermon", { sequence: 3, length: 1800 }),
    item("Evening Service", { sequence: 4, itemType: "header" }),
    song("vespers", "D", { sequence: 5, length: 300 }),
    item("reading", { sequence: 6, length: 60 }),
  ];
  const morning = time({});
  const evening = time({
    id: "evening",
    startsAt: new Date("2026-12-28T02:00:00Z"),
  });

  it("starts again in the evening", () => {
    expect(clockOf(order, [evening, morning])).toStrictEqual([
      ["Morning Service", null],
      ["opener", "18:00:00"],
      ["sermon", "18:05:00"],
      ["Evening Service", null],
      ["vespers", "02:00:00"],
      ["reading", "02:05:00"],
    ]);
  });

  it("names the service it follows only when it follows one", () => {
    const zone = "America/Los_Angeles";
    const oneOrder = order.filter(({ itemType }) => itemType !== "header");
    expect([
      briefClockLabel(order, [morning, evening], zone),
      briefClockLabel(oneOrder, [morning, evening], zone),
    ]).toStrictEqual([null, "10:00 AM service"]);
  });
});

describe("the rest of the brief", () => {
  it("gives each song its key, tempo, this plan's sequence, and a hard key change", () => {
    const arrangement = {
      archivedAt: null,
      id: "a1",
      name: "Live",
      length: null,
      sequence: ["Verse 1", "Chorus"],
      bpm: 72,
      meter: "4/4",
    };
    const [opener, next] = briefOrder(
      [
        song("opener", "B", { sequence: 1, arrangement }),
        song("next", "Bb", {
          sequence: 2,
          arrangement,
          customArrangementSequence: ["Chorus", "Chorus"],
        }),
      ],
      []
    );
    expect(opener).toMatchObject({
      key: "B",
      arrangement: "Live · 72 bpm · 4/4",
      sequence: ["Verse 1", "Chorus"],
      keyChange: null,
    });
    expect(next).toMatchObject({
      sequence: ["Chorus", "Chorus"],
      keyChange: "B to Bb: a hard jump",
    });
  });

  it("names who a time calls, by team or single position, unless it calls everyone", () => {
    const vocals: TeamPositionGroup = {
      teamId: "vocals",
      teamName: "Vocals",
      positions: [
        { id: "alto", name: "Alto", teamId: "vocals", neededCount: 1 },
      ],
    };
    const called = briefTimes(
      [
        time({ id: "service", assignedTeamIds: ["band", "vocals"] }),
        time({
          id: "rehearsal",
          timeType: "rehearsal",
          startsAt: new Date("2026-12-27T16:00:00Z"),
          assignedTeamIds: ["band"],
          assignedPositionIds: ["alto"],
        }),
        time({
          id: "band only",
          name: "Band check",
          startsAt: new Date("2026-12-27T15:00:00Z"),
          assignedTeamIds: ["band"],
        }),
      ],
      [band, vocals]
    ).map((entry) => [entry.name, entry.called]);
    expect(called).toStrictEqual([
      ["Band check", ["Band"]],
      ["Rehearsal", ["Band", "Alto"]],
      ["Service", []],
    ]);
  });

  it("leaves out an arrangement name that says nothing", () => {
    const [opener] = briefOrder(
      [
        song("opener", "G", {
          arrangement: {
            archivedAt: null,
            id: "a1",
            name: "Default Arrangement",
            length: null,
            sequence: [],
            bpm: 72,
            meter: null,
          },
        }),
      ],
      []
    );
    expect(opener?.arrangement).toBe("72 bpm");
  });

  it("keeps the arrangement and key a song is played in, to open its chart", () => {
    const [opener, welcome] = briefOrder(
      [
        song("opener", "G", {
          song: {
            id: "s1",
            title: "Opener",
            author: "",
            themes: "",
            lastScheduledAt: null,
          },
          arrangement: {
            archivedAt: null,
            id: "a1",
            name: "",
            length: null,
            sequence: [],
          },
        }),
        item("welcome", { sequence: 2 }),
      ],
      []
    );
    expect(opener?.song).toStrictEqual({
      id: "s1",
      arrangementId: "a1",
      keyId: "opener-key",
    });
    expect(welcome?.song).toBeNull();
  });

  it("lists who is serving and what is still open, without unrequested positions", () => {
    expect(briefTeams([band])).toStrictEqual([
      {
        id: "band",
        name: "Band",
        positions: [
          {
            id: "keys",
            name: "Keys",
            people: [{ id: "pp1", name: "Ana Ruiz", confirmed: false }],
            openCount: 0,
          },
          { id: "drums", name: "Drums", people: [], openCount: 1 },
        ],
      },
    ]);
  });
});

describe("the brief as a message", () => {
  const heading = {
    title: "Come and See",
    detail: "Sunday Service · Sun, Dec 27",
  };
  const zone = "America/Los_Angeles";

  it("lists the times, the songs with their keys, and the team", () => {
    const vocals: TeamPositionGroup = {
      teamId: "vocals",
      teamName: "Vocals",
      positions: [
        {
          id: "alto",
          name: "Alto",
          teamId: "vocals",
          neededCount: 2,
          filledPeople: [
            {
              id: "p2",
              planPersonId: "pp2",
              name: "Ben Cole",
              status: "confirmed",
              rawStatus: "C",
              notification: null,
            },
          ],
        },
      ],
    };
    expect(
      briefText(
        heading,
        [
          song("Kindle", "G", { sequence: 2 }),
          item("Welcome", { sequence: 3 }),
          item("Worship", { sequence: 1, itemType: "header" }),
          item("Morning Light", { sequence: 4, itemType: "song" }),
        ],
        [
          time({}),
          time({
            id: "rehearsal",
            timeType: "rehearsal",
            // Thursday evening in Los Angeles, already Friday in UTC.
            startsAt: new Date("2026-12-25T03:00:00Z"),
            assignedTeamIds: ["band"],
          }),
        ],
        [band, vocals],
        zone
      )
    ).toBe(
      `Come and See
Sunday Service · Sun, Dec 27

Thu, Dec 24, 7:00 PM: Rehearsal (Band)
Sun, Dec 27, 10:00 AM: Service

Songs
Kindle (G)
Morning Light

Band
Keys: Ana Ruiz (not confirmed)
Drums: 1 open

Vocals
Alto: Ben Cole, 2 open`
    );
  });

  it("says who leads a song, but not a leader who declined or left the plan", () => {
    const [, songs] = briefText(
      heading,
      [
        song("Kindle", "G", {
          leaders: [
            { kind: "position", id: "keys" },
            { kind: "position", id: "drums" },
          ],
        }),
        song("Harbor", "D", {
          sequence: 2,
          leaders: [{ kind: "person", id: "gone" }],
        }),
      ],
      [],
      [band],
      zone
    ).split("\n\n");

    expect(songs).toBe(`Songs
Kindle (G), led by Ana Ruiz and Drums (open)
Harbor (D)`);
  });

  it("says what to rehearse first after the songs", () => {
    expect(
      briefText(heading, [song("Kindle", "G", {})], [], [], zone, [
        "Kindle (G): New to 4 of 11",
      ])
    ).toBe(`Come and See
Sunday Service · Sun, Dec 27

Songs
Kindle (G)

Rehearse first
Kindle (G): New to 4 of 11`);
  });

  it("leaves out what the plan doesn't have yet", () => {
    expect(briefText(heading, [], [time({})], [], zone)).toBe(
      `Come and See
Sunday Service · Sun, Dec 27

10:00 AM: Service`
    );
  });
});
