import { createOptimisticBasicPlanItem } from "@pcobooster/planning-center-models/plan-item-order";
import { describe, expect, it } from "vitest";

import { songsReadyAgain } from "./songs-ready";
import type { KnownSets } from "./songs-ready";

const NOTHING_KNOWN: KnownSets = { sets: [], completeSince: null };

const song = (id: string, lastScheduledAt: string | null) => ({
  id,
  title: id,
  author: "",
  themes: "",
  hidden: false,
  lastScheduledAt: lastScheduledAt === null ? null : new Date(lastScheduledAt),
});

const set = (date: string, ...songIds: string[]) => ({
  plan: {
    id: date,
    title: "",
    createdAt: new Date("2026-01-01T00:00:00Z"),
    sortDate: new Date(date),
  },
  items: songIds.map((id) => ({
    ...createOptimisticBasicPlanItem(id, "item", 0),
    itemType: "song" as const,
    song: song(id, null),
  })),
});

/** For Sunday Nov 1, chosen on Wednesday Oct 7: 4 to 12 weeks before is Aug 9 to Oct 4. */
const ready = (
  library: Parameters<typeof songsReadyAgain>[0],
  known: KnownSets
) =>
  songsReadyAgain(library, known, {
    planDate: new Date("2026-11-01T18:00:00Z"),
    now: new Date("2026-10-07T17:00:00Z"),
    timeZone: "America/Los_Angeles",
  }).map(({ song: { id }, lastSung }) => [
    id,
    lastSung.toISOString().slice(0, 10),
  ]);

describe("songs ready to sing again", () => {
  it("offers songs last sung 4 to 12 weeks before the plan, the longest rested first", () => {
    expect(
      ready(
        [
          song("four weeks", "2026-10-04T17:00:00Z"),
          song("three weeks", "2026-10-06T17:00:00Z"),
          song("eight weeks", "2026-09-06T17:00:00Z"),
          song("twelve weeks", "2026-08-09T17:00:00Z"),
          song("last spring", "2026-04-12T17:00:00Z"),
          song("never", null),
        ],
        NOTHING_KNOWN
      )
    ).toStrictEqual([
      ["twelve weeks", "2026-08-09"],
      ["eight weeks", "2026-09-06"],
      ["four weeks", "2026-10-04"],
    ]);
  });

  it("counts days on the congregation's calendar", () => {
    // Sunday evening in Los Angeles, Monday in UTC.
    expect(
      ready([song("evening", "2026-10-05T02:00:00Z")], NOTHING_KNOWN)
    ).toStrictEqual([["evening", "2026-10-05"]]);
  });

  it("goes by this service's own sets where they are read", () => {
    expect(
      ready(
        [
          // At the youth night in October, but last here in September.
          song("shared", "2026-10-03T17:00:00Z"),
          // Within the sets read, yet on none of them: another service's song.
          song("youth only", "2026-09-22T02:00:00Z"),
          // Before the sets read, so nobody can tell whose it was.
          song("older", "2026-08-16T17:00:00Z"),
          song("planned", "2026-09-13T17:00:00Z"),
          // Rested here, but the youth night has it four days before.
          song("days before", "2026-10-28T02:00:00Z"),
          // Rested here, and nowhere near the plan elsewhere.
          song("months after", "2027-01-20T02:00:00Z"),
        ],
        {
          sets: [
            set("2026-10-11T17:00:00Z", "planned"),
            set("2026-09-20T17:00:00Z", "shared"),
            set("2026-09-13T17:00:00Z", "shared", "planned"),
            set("2026-09-08T17:00:00Z", "days before", "months after"),
          ],
          completeSince: "2026-09-07",
        }
      )
    ).toStrictEqual([
      ["shared", "2026-09-20"],
      ["older", "2026-08-16"],
      ["months after", "2026-09-08"],
    ]);
  });

  it("doesn’t take a song kept as a backup for sung", () => {
    const kept = set("2026-10-11T17:00:00Z", "opener", "sung before", "never");
    const [opener, ...backups] = kept.items;
    const header = {
      ...createOptimisticBasicPlanItem("backup", "header", 1),
      title: "Backup",
    };
    expect(
      ready(
        [
          song("sung before", "2026-10-11T17:00:00Z"),
          song("never", "2026-10-11T17:00:00Z"),
        ],
        {
          sets: [
            {
              ...kept,
              items: [
                ...(opener === undefined ? [] : [opener]),
                header,
                ...backups.map((item) => ({ ...item, sequence: 2 })),
              ],
            },
            set("2026-09-13T17:00:00Z", "sung before"),
          ],
          completeSince: "2026-09-07",
        }
      )
    ).toStrictEqual([["sung before", "2026-09-13"]]);
  });
});
