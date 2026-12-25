import {
  followLiveService,
  formatCountdown,
  livePollInterval,
  paceLabel,
  secondsLeft,
} from "@pcobooster/planning-center-models/live-service";
import type { LiveRecord } from "@pcobooster/planning-center-models/live-service";
import type {
  PlanItem,
  PlanTime,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const item = (
  id: string,
  sequence: number,
  length: number,
  fields: Partial<PlanItem> = {}
): PlanItem => ({
  id,
  title: id,
  itemType: "item",
  sequence,
  servicePosition: "during",
  length,
  description: "",
  htmlDetails: "",
  customArrangementSequence: [],
  song: null,
  arrangement: null,
  key: null,
  layout: null,
  ...fields,
});

const time = (id: string, startsAt: string): PlanTime => ({
  id,
  name: "",
  startsAt: new Date(startsAt),
  endsAt: null,
  timeType: "service",
  teamReminders: null,
  assignedTeamIds: [],
  assignedPositionIds: [],
  splitTeamRehearsalAssignmentIds: [],
});

/** A one minute countdown, then an eight minute service at 9:00 and again at 11:00. */
const items = [
  item("countdown", 1, 60, { servicePosition: "pre" }),
  item("worship", 2, 0, { itemType: "header" }),
  item("song", 3, 120),
  item("message", 4, 300),
  item("closing", 5, 60),
];
const times = [
  time("first", "2026-12-27T09:00:00Z"),
  time("second", "2026-12-27T11:00:00Z"),
];

const record = (
  itemId: string,
  planTimeId: string,
  startedAt: string | null = null,
  endedAt: string | null = null
): LiveRecord => ({
  itemId,
  planTimeId,
  startedAt: startedAt === null ? null : new Date(startedAt),
  endedAt: endedAt === null ? null : new Date(endedAt),
  excluded: false,
});

const follow = (records: readonly LiveRecord[], now: string) =>
  followLiveService({ items, times, records, now: new Date(now) });

/** The first service from start to finish. */
const firstDone = [
  record("countdown", "first", "2026-12-27T08:59:00Z", "2026-12-27T09:00:00Z"),
  record("song", "first", "2026-12-27T09:00:00Z", "2026-12-27T09:02:00Z"),
  record("message", "first", "2026-12-27T09:02:00Z", "2026-12-27T09:07:00Z"),
  record("closing", "first", "2026-12-27T09:07:00Z", "2026-12-27T09:08:00Z"),
];

const titles = (service: ReturnType<typeof follow>) =>
  service === null || service.phase === "finished"
    ? []
    : service.upcoming.map((entry) => entry.item.id);

describe(followLiveService, () => {
  it("waits for the first service with its order, though LIVE has made empty records", () => {
    const service = follow(
      [record("countdown", "first"), record("song", "first")],
      "2026-12-27T08:50:00Z"
    );

    expect(service).toMatchObject({
      phase: "waiting",
      startsAt: new Date("2026-12-27T09:00:00Z"),
    });
    expect(titles(service)).toStrictEqual([
      "countdown",
      "song",
      "message",
      "closing",
    ]);
  });

  it("follows an item that started late, moving everything after it", () => {
    const service = follow(
      [
        record("song", "first", "2026-12-27T09:00:00Z", "2026-12-27T09:05:00Z"),
        record("message", "first", "2026-12-27T09:05:00Z"),
      ],
      "2026-12-27T09:06:00Z"
    );

    expect(service).toMatchObject({
      phase: "running",
      current: { id: "message" },
      behind: 180,
      endsAt: new Date("2026-12-27T09:11:00Z"),
      upcoming: [
        {
          item: { id: "closing" },
          startsAt: new Date("2026-12-27T09:10:00Z"),
        },
      ],
    });
  });

  it("falls further behind while an item runs over", () => {
    expect(
      follow(
        [record("song", "first", "2026-12-27T09:00:00Z")],
        "2026-12-27T09:03:30Z"
      )
    ).toMatchObject({ current: { id: "song" }, behind: 90 });
  });

  it("is on time when the countdown starts its own length before the service", () => {
    expect(
      follow(
        [record("countdown", "first", "2026-12-27T08:59:00Z")],
        "2026-12-27T08:59:20Z"
      )
    ).toMatchObject({
      current: { id: "countdown" },
      behind: 0,
      endsAt: new Date("2026-12-27T09:08:00Z"),
    });
  });

  it("waits for the second service once the first has ended", () => {
    expect(follow(firstDone, "2026-12-27T09:30:00Z")).toMatchObject({
      phase: "waiting",
      startsAt: new Date("2026-12-27T11:00:00Z"),
    });
  });

  it("finishes after the last service", () => {
    const secondDone = firstDone.map((done) => ({
      ...done,
      planTimeId: "second",
    }));

    expect(
      follow([...firstDone, ...secondDone], "2026-12-27T11:09:00Z")
    ).toStrictEqual({ phase: "finished" });
  });

  it("moves on from a last item nobody closed", () => {
    expect(
      follow(
        [
          ...firstDone.slice(0, 3),
          record("closing", "first", "2026-12-27T09:07:00Z"),
        ],
        "2026-12-27T10:15:00Z"
      )
    ).toMatchObject({
      phase: "waiting",
      startsAt: new Date("2026-12-27T11:00:00Z"),
    });
  });

  it("finishes a day when LIVE was never used", () => {
    expect(follow([], "2026-12-28T09:00:00Z")).toStrictEqual({
      phase: "finished",
    });
  });

  it("leaves out an item this service skips", () => {
    expect(
      titles(
        follow(
          [
            record("song", "first", "2026-12-27T09:00:00Z"),
            { ...record("message", "first"), excluded: true },
          ],
          "2026-12-27T09:01:00Z"
        )
      )
    ).toStrictEqual(["closing"]);
  });

  it("plans no time for backup songs, until one is played", () => {
    const withBackup = [
      ...items,
      item("backup", 6, 0, { title: "Backup", itemType: "header" }),
      item("spare", 7, 240),
    ];
    const at = (records: readonly LiveRecord[], now: string) =>
      followLiveService({
        items: withBackup,
        times,
        records,
        now: new Date(now),
      });

    expect(
      at(
        [record("message", "first", "2026-12-27T09:02:00Z")],
        "2026-12-27T09:03:00Z"
      )
    ).toMatchObject({
      behind: 0,
      endsAt: new Date("2026-12-27T09:08:00Z"),
      upcoming: [
        {
          item: { id: "closing" },
          startsAt: new Date("2026-12-27T09:07:00Z"),
        },
        { item: { id: "spare" }, startsAt: null },
      ],
    });
    expect(
      at(
        [record("spare", "first", "2026-12-27T09:08:00Z")],
        "2026-12-27T09:09:00Z"
      )
    ).toMatchObject({
      behind: 240,
      endsAt: new Date("2026-12-27T09:12:00Z"),
    });
  });

  it("follows each service of an order that holds two at its own time", () => {
    const morningAndEvening = [
      item("morning", 1, 0, { title: "Morning Service", itemType: "header" }),
      item("welcome", 2, 300),
      item("sermon", 3, 1800),
      item("evening", 4, 0, { title: "Evening Service", itemType: "header" }),
      item("prayer", 5, 600),
      item("teaching", 6, 2400),
    ];
    const evening = [
      time("first", "2026-12-27T09:00:00Z"),
      time("second", "2026-12-27T18:00:00Z"),
    ];
    const at = (records: readonly LiveRecord[], now: string) =>
      followLiveService({
        items: morningAndEvening,
        times: evening,
        records,
        now: new Date(now),
      });
    const sermon = record("sermon", "first", "2026-12-27T09:05:00Z");

    expect(at([sermon], "2026-12-27T09:10:00Z")).toMatchObject({
      behind: 0,
      endsAt: new Date("2026-12-27T09:35:00Z"),
      upcoming: [],
    });
    const waiting = at(
      [{ ...sermon, endedAt: new Date("2026-12-27T09:35:00Z") }],
      "2026-12-27T12:00:00Z"
    );
    expect(waiting).toMatchObject({
      phase: "waiting",
      startsAt: new Date("2026-12-27T18:00:00Z"),
      upcoming: [
        {
          item: { id: "prayer" },
          startsAt: new Date("2026-12-27T18:00:00Z"),
        },
        {
          item: { id: "teaching" },
          startsAt: new Date("2026-12-27T18:10:00Z"),
        },
      ],
    });
    // LIVE went on into the evening without moving to its time.
    expect(
      at(
        [record("prayer", "first", "2026-12-27T18:00:00Z")],
        "2026-12-27T18:05:00Z"
      )
    ).toMatchObject({
      current: { id: "prayer" },
      behind: null,
      endsAt: new Date("2026-12-27T18:50:00Z"),
    });
  });

  it("guesses a missing song length, and says that it did", () => {
    const service = followLiveService({
      items: [
        item("first song", 1, 240, { itemType: "song" }),
        item("second song", 2, 0, { itemType: "song" }),
        item("message", 3, 600),
      ],
      times,
      records: [record("first song", "first", "2026-12-27T09:00:00Z")],
      now: new Date("2026-12-27T09:01:00Z"),
    });

    expect(service).toMatchObject({
      behind: 0,
      isBehindAbout: false,
      endsAt: new Date("2026-12-27T09:18:00Z"),
      isEndAbout: true,
      upcoming: [
        { startsAt: new Date("2026-12-27T09:04:00Z"), isAbout: false },
        { startsAt: new Date("2026-12-27T09:08:00Z"), isAbout: true },
      ],
    });
  });

  it("starts the service on time after a warm-up", () => {
    const withWarmUp = [
      item("warm-up", 0, 0, { itemType: "song" }),
      ...items.slice(1),
    ];
    const at = (records: readonly LiveRecord[]) =>
      followLiveService({
        items: withWarmUp,
        times,
        records,
        now: new Date("2026-12-27T08:40:00Z"),
      });

    expect(titles(at([]))).toStrictEqual(["song", "message", "closing"]);
    expect(
      at([record("warm-up", "first", "2026-12-27T08:30:00Z")])
    ).toMatchObject({
      current: { id: "warm-up" },
      behind: 0,
      upcoming: [
        { startsAt: new Date("2026-12-27T09:00:00Z") },
        { startsAt: new Date("2026-12-27T09:02:00Z") },
        { startsAt: new Date("2026-12-27T09:07:00Z") },
      ],
    });
  });

  it("claims no pace for a plan without lengths", () => {
    expect(
      followLiveService({
        items: [item("song", 1, 0), item("message", 2, 0)],
        times,
        records: [record("song", "first", "2026-12-27T09:00:00Z")],
        now: new Date("2026-12-27T09:01:00Z"),
      })
    ).toMatchObject({
      current: { id: "song" },
      behind: null,
      endsAt: null,
      upcoming: [{ item: { id: "message" }, startsAt: null }],
    });
  });
});

describe("the live clock", () => {
  it("counts an item down, then up once it runs over", () => {
    const song = item("song", 1, 120);
    const startedAt = new Date("2026-12-27T09:00:00Z");
    const at = (now: string) => secondsLeft(song, startedAt, new Date(now));

    expect(at("2026-12-27T09:00:55Z")).toBe(65);
    expect(at("2026-12-27T09:02:42Z")).toBe(-42);
  });

  it("reads like a stage clock", () => {
    expect([65, 3729, 0, -42].map(formatCountdown)).toStrictEqual([
      "1:05",
      "1:02:09",
      "0:00",
      "+0:42",
    ]);
  });

  it("names the pace in whole minutes", () => {
    expect(
      [40, -59, 185, -130].map((behind) => paceLabel(behind, false))
    ).toStrictEqual(["On time", "On time", "3 min behind", "2 min ahead"]);
    expect(paceLabel(185, true)).toBe("~3 min behind");
  });
});

const intervalAt = (now: string) =>
  livePollInterval(follow([], now), new Date(now));

describe(livePollInterval, () => {
  it("asks every five seconds from an hour before a service, and every minute otherwise", () => {
    expect(intervalAt("2026-12-27T08:10:00Z")).toBe(5000);
    expect(intervalAt("2026-12-26T09:00:00Z")).toBe(60_000);
  });
});
