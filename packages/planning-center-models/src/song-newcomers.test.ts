import type { PastOrderOf } from "@pcobooster/planning-center-models/past-songs";
import {
  musiciansOf,
  playersAfter,
  songNewcomers,
} from "@pcobooster/planning-center-models/song-newcomers";
import type { SongPast } from "@pcobooster/planning-center-models/song-newcomers";
import type {
  FilledPositionPerson,
  PlanItem,
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const ZONE = "America/Los_Angeles";
const TODAY = "2026-12-25";

const row = (
  id: string,
  itemType: PlanItem["itemType"],
  title: string,
  sequence: number
): PlanItem => ({
  id,
  title,
  itemType,
  sequence,
  servicePosition: "during",
  length: 240,
  description: "",
  htmlDetails: "",
  customArrangementSequence: [],
  song:
    itemType === "song"
      ? { id: title, title, author: "", themes: "", lastScheduledAt: null }
      : null,
  arrangement: null,
  key: null,
  layout: null,
});

const time = (id: string, name: string, startsAt: string): PlanTime => ({
  id,
  name,
  startsAt: new Date(startsAt),
  endsAt: null,
  timeType: "service",
  teamReminders: [],
  assignedTeamIds: [],
  assignedPositionIds: [],
  splitTeamRehearsalAssignmentIds: [],
});
const TIMES = [
  time("am", "Morning", "2026-12-27T18:00:00Z"),
  time("pm", "Evening", "2026-12-28T02:00:00Z"),
];

const person = (
  personId: string,
  overrides: Partial<FilledPositionPerson> = {}
): FilledPositionPerson => ({
  id: personId,
  planPersonId: personId,
  personId,
  name: personId,
  status: "confirmed",
  rawStatus: "C",
  notification: null,
  ...overrides,
});

const team = (
  teamName: string,
  seats: Record<string, FilledPositionPerson[]>
): TeamPositionGroup => ({
  teamId: teamName,
  teamName,
  positions: Object.entries(seats).map(([name, filledPeople]) => ({
    id: name,
    name,
    teamId: teamName,
    filledPeople,
  })),
});

const past = (planIds: Record<string, string | null>): SongPast => ({
  entries: Object.entries(planIds).map(([date, planId]) => ({
    planId,
    sortDate: new Date(`${date}T18:00:00Z`),
  })),
  truncated: false,
});

/** Each past plan as "p1" for someone on drums, or "p1/Team/Position". */
const onPlans = (plans: Record<string, readonly string[]>) =>
  new Map(
    Object.entries(plans).map(([personId, planIds]) => [
      personId,
      planIds.map((seat) => {
        const [planId = "", teamName = "Band", positionName = "Drums"] =
          seat.split("/");
        return { planId, teamName, positionName };
      }),
    ])
  );

/** "River: ana, ben of 3", for each marked song, then who is new to every song. */
const summary = (
  items: readonly PlanItem[],
  groups: readonly TeamPositionGroup[],
  histories: Record<string, SongPast>,
  plans: Record<string, readonly string[]>,
  times: readonly PlanTime[] = [],
  /** Without one, every past plan is one service with every song. */
  orderOf: PastOrderOf = () =>
    Object.keys(histories).map((songId) => ({ songId, half: null }))
) => {
  const { bySong, toEverySong } = songNewcomers(
    { items, times, musicians: musiciansOf(groups, times) },
    new Map(Object.entries(histories)),
    { plans: onPlans(plans), orderOf },
    TODAY,
    ZONE
  );
  return [
    ...[...bySong].map(
      ([id, { people, total }]) =>
        `${id}: ${people.map(({ name }) => name).join(", ")} of ${total}`
    ),
    ...toEverySong.map(({ name }) => `every song: ${name}`),
  ];
};

const BAND = team("Band", { Drums: [person("ana")], Keys: [person("ben")] });
const RIVER = row("s1", "song", "River", 1);

describe(musiciansOf, () => {
  it("lists the band and singers once each, without the sound desk or anyone who declined", () => {
    const musicians = musiciansOf(
      [
        team("Band", {
          Drums: [person("ana"), person("cy", { rawStatus: "D" })],
          Sound: [person("dee")],
        }),
        team("Vocals", { Alto: [person("ana")] }),
      ],
      []
    );
    expect(musicians).toStrictEqual([
      {
        personId: "ana",
        name: "ana",
        positions: ["Drums", "Alto"],
        serviceTimes: [],
      },
    ]);
  });
});

/** River's marks for ana, who played an evening it was listed for, and ben, who played either. */
const marksWith = (orderOf: PastOrderOf) =>
  summary(
    [RIVER],
    [BAND],
    { River: past({ "2026-11-01": "p1" }) },
    { ana: ["p1/Band/Drums PM"], ben: ["p1/Band/Keys"] },
    [],
    orderOf
  );

describe(songNewcomers, () => {
  it("names who wasn't on any plan with the song, and out of how many", () => {
    expect(
      summary(
        [RIVER, row("s2", "song", "Dawn", 2)],
        [BAND],
        {
          River: past({ "2026-11-01": "p1", "2026-06-07": "p2" }),
          Dawn: past({ "2026-11-01": "p1" }),
        },
        { ana: ["p1"], ben: ["p2"] }
      )
    ).toStrictEqual(["s2: ben of 2"]);
  });

  it("takes nothing from plans still ahead", () => {
    expect(
      summary(
        [RIVER],
        [BAND],
        { River: past({ "2026-12-27": "next", "2026-11-01": "p1" }) },
        { ana: ["next"], ben: ["next", "p1"] }
      )
    ).toStrictEqual(["s1: ana of 2"]);
  });

  it("counts past plans they played, sang or led on, not ones they ran a camera or coffee for", () => {
    const crew = team("Band", {
      Drums: [person("ana"), person("ben")],
      Keys: [person("cy"), person("dee")],
    });
    expect(
      summary(
        [RIVER],
        [crew],
        { River: past({ "2026-11-01": "p1" }) },
        {
          ana: ["p1/Audio Visual/Camera 2"],
          ben: ["p1/Leaders/Leader - AM"],
          cy: ["p1/Cafe/Coffee", "p1/Vocals/Alto - AM"],
          dee: ["p1/Cafe/Coffee"],
        }
      )
    ).toStrictEqual(["s1: ana, dee of 4"]);
  });

  it("asks only the people on the song's own service", () => {
    const evening = person("eve", { serviceTimeIds: ["pm"] });
    const morning = person("max", { serviceTimeIds: ["am"] });
    expect(
      summary(
        [
          row("h1", "header", "Morning service", 1),
          row("s1", "song", "River", 2),
          row("h2", "header", "Evening service", 3),
          row("s2", "song", "Dawn", 4),
        ],
        [team("Band", { Drums: [morning, evening] })],
        {
          River: past({ "2026-11-01": "p1" }),
          Dawn: past({ "2026-11-01": "p1" }),
        },
        { max: [], eve: ["p1"] },
        TIMES
      )
    ).toStrictEqual(["s1: max of 1"]);
  });

  it("counts a past plan only for the service they were at, and not for a backup", () => {
    expect([
      marksWith(() => [{ songId: "River", half: "am" }]),
      marksWith(() => [{ songId: "River", half: "pm" }]),
      marksWith(() => []),
      marksWith(() => {}),
      marksWith(() => null),
    ]).toStrictEqual([["s1: ana of 2"], [], ["s1: ana, ben of 2"], [], []]);
  });

  it("says nothing about a song when a past isn't known in full", () => {
    const known = past({ "2026-11-01": "p1" });
    expect(
      [
        summary([RIVER], [BAND], { River: known }, { ana: [] }),
        summary([RIVER], [BAND], {}, { ana: [], ben: [] }),
        summary(
          [RIVER],
          [BAND],
          { River: { ...known, truncated: true } },
          { ana: [], ben: [] }
        ),
        summary(
          [RIVER],
          [BAND],
          { River: past({ "2026-11-01": null }) },
          { ana: [], ben: [] }
        ),
        summary([RIVER], [BAND], { River: known }, { ana: [], ben: [] }),
      ].map((marks) => marks.length)
    ).toStrictEqual([0, 0, 0, 0, 1]);
  });

  it("says once who is new to every song, and marks only the songs new to someone else too", () => {
    const songs = ["River", "Dawn", "Hill"].map((title, index) =>
      row(`s${index + 1}`, "song", title, index + 1)
    );
    const known = past({ "2026-11-01": "p1" });
    const pasts = {
      River: known,
      Dawn: known,
      Hill: past({ "2026-06-07": "p2" }),
    };
    const plans = { ana: [], ben: ["p1"] };
    expect([
      summary(songs, [BAND], pasts, plans),
      // The church hasn't sung it in a year either, so it is new to ana too.
      summary(
        [...songs, row("s4", "song", "Stone", 4)],
        [BAND],
        { ...pasts, Stone: past({}) },
        plans
      ),
      // Whether ana was on it can't be told.
      summary([...songs, row("s4", "song", "Stone", 4)], [BAND], pasts, plans),
      summary(songs.slice(0, 2), [BAND], pasts, plans),
    ]).toStrictEqual([
      ["s3: ana, ben of 2", "every song: ana"],
      ["s3: ana, ben of 2", "every song: ana"],
      ["s1: ana of 2", "s2: ana of 2", "s3: ana, ben of 2"],
      ["s1: ana of 2", "s2: ana of 2"],
    ]);
  });

  it("goes by each person's own service", () => {
    const known = past({ "2026-11-01": "p1" });
    expect(
      summary(
        [
          row("h1", "header", "Morning service", 1),
          row("s1", "song", "River", 2),
          row("s2", "song", "Dawn", 3),
          row("s3", "song", "Hill", 4),
          row("h2", "header", "Evening service", 5),
          row("s4", "song", "Stone", 6),
        ],
        [
          team("Band", {
            Drums: [
              person("max", { serviceTimeIds: ["am"] }),
              person("eve", { serviceTimeIds: ["pm"] }),
            ],
          }),
        ],
        { River: known, Dawn: known, Hill: known, Stone: known },
        { max: [], eve: [] },
        TIMES
      )
    ).toStrictEqual(["s4: eve of 1", "every song: max"]);
  });

  it("leaves out backups, and songs nobody sang in the past year", () => {
    const known = past({ "2026-11-01": "p1" });
    expect(
      summary(
        [
          RIVER,
          row("s2", "song", "Dawn", 2),
          row("h", "header", "Backup", 3),
          row("s3", "song", "Hill", 4),
        ],
        [BAND],
        { River: known, Dawn: past({}), Hill: known },
        { ana: [], ben: ["p1"] }
      )
    ).toStrictEqual(["s1: ana of 2"]);
  });
});

describe(playersAfter, () => {
  const musicians = musiciansOf(
    [
      team("Band", {
        Drums: [person("max", { serviceTimeIds: ["am"] })],
        Keys: [person("eve", { serviceTimeIds: ["pm"] }), person("ana")],
      }),
    ],
    TIMES
  );
  const namesAfter = (items: readonly PlanItem[], itemId: string | null) =>
    playersAfter({ items, times: TIMES, musicians }, itemId).map(
      ({ name }) => name
    );
  const TWO_SERVICES = [
    row("h1", "header", "Morning service", 1),
    row("s1", "song", "River", 2),
    row("h2", "header", "Evening service", 3),
    row("s2", "song", "Dawn", 4),
  ];

  it("counts the service the song would land in, and anyone whose service isn't known", () => {
    expect([
      namesAfter(TWO_SERVICES, "s1"),
      namesAfter(
        [
          { ...row("w", "song", "Vocal warm-up", 0), length: null },
          ...TWO_SERVICES,
        ],
        "s1"
      ),
      namesAfter(TWO_SERVICES, "h2"),
    ]).toStrictEqual([
      ["max", "ana"],
      ["max", "ana"],
      ["eve", "ana"],
    ]);
  });

  it("counts everyone where one order serves the whole plan", () => {
    expect([namesAfter([RIVER], "s1"), namesAfter([], null)]).toStrictEqual([
      ["max", "eve", "ana"],
      ["max", "eve", "ana"],
    ]);
  });
});
