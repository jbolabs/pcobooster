import {
  lastPlayedBy,
  pastSongsOf,
} from "@pcobooster/planning-center-models/past-songs";
import type { PastOrderOf } from "@pcobooster/planning-center-models/past-songs";
import { describe, expect, it } from "vitest";

/** "# Evening service" is a header; anything else is a song. */
const orderOf = (...rows: string[]) =>
  pastSongsOf(
    rows.map((row, index) => {
      const isHeader = row.startsWith("# ");
      return {
        id: `row-${index}`,
        itemType: isHeader ? "header" : "song",
        title: row.replace("# ", ""),
        sequence: index + 1,
        songId: isHeader ? null : row,
      } as const;
    })
  );

const songsIn = (...rows: string[]): string[] =>
  orderOf(...rows).map(({ songId, half }) => `${songId} ${half ?? "any"}`);

const plays = [
  { planId: "january", sortDate: new Date("2026-01-04T18:00:00Z") },
  { planId: "august", sortDate: new Date("2026-08-02T18:00:00Z") },
];

const seat = (planId: string, positionName: string, teamName = "Band") => ({
  planId,
  positionName,
  teamName,
});

const lastOf = (
  seats: readonly ReturnType<typeof seat>[],
  orders: Record<string, ReturnType<PastOrderOf>>
): string | null => {
  const last = lastPlayedBy("River", plays, seats, (planId) => orders[planId]);
  return last === null ? "not known" : (last.play?.planId ?? "never");
};

describe(pastSongsOf, () => {
  it("tells the morning's songs from the evening's", () => {
    expect(
      songsIn(
        "Opener",
        "# Morning Service",
        "River",
        "# Message",
        "Dawn",
        "# *** P.M. SERVICE ***",
        "River"
      )
    ).toStrictEqual(["Opener am", "River am", "Dawn am", "River pm"]);
  });

  it.each([
    [["# Sunday Morning", "River", "# Sunday Evening", "Dawn"]],
    [["# 10:00 AM", "River", "# 6:00 PM", "Dawn"]],
    [["# Morning worship", "River", "# Evening worship", "Dawn"]],
  ])("reads the services in %j", (rows) => {
    expect(songsIn(...rows)).toStrictEqual(["River am", "Dawn pm"]);
  });

  it.each([
    [["River", "Dawn"]],
    [["# Morning service", "River", "Dawn"]],
    [["# First service", "River", "# Second service", "Dawn"]],
    [["# Morning service", "River", "# No evening service", "Dawn"]],
    [["# Morning prayer", "River", "# Evening offering", "Dawn"]],
  ])("doesn't guess a service in %j", (rows) => {
    expect(songsIn(...rows)).toStrictEqual(["River any", "Dawn any"]);
  });

  it("leaves out what was in reserve, up to the next header", () => {
    expect(
      songsIn(
        "# Morning service",
        "River",
        "# Backup",
        "Dawn",
        "# Evening service",
        "Hill"
      )
    ).toStrictEqual(["River am", "Hill pm"]);
  });
});

describe(lastPlayedBy, () => {
  const morning = orderOf("# Morning", "River", "# Evening", "Dawn");
  const evening = orderOf("# Morning", "Dawn", "# Evening", "River");

  it.each([
    ["Drums PM", "Band", "never"],
    ["Drums - AM", "Band", "august"],
    ["Drums-AM Only", "Band", "august"],
    ["Drums", "Evening band", "never"],
    ["Drums", "Band", "august"],
    ["Drums AM & PM", "Band", "august"],
    ["Steam Drums", "Band", "august"],
  ])("goes by the service of %s in %s", (position, team, expected) => {
    expect(lastOf([seat("august", position, team)], { august: morning })).toBe(
      expected
    );
  });

  it("goes back to the last time it was at their own service", () => {
    expect(
      lastOf([seat("august", "Drums PM"), seat("january", "Drums PM")], {
        august: morning,
        january: evening,
      })
    ).toBe("january");
  });

  it("counts whoever was on for both services", () => {
    expect(
      lastOf([seat("august", "Drums PM"), seat("august", "Keys AM")], {
        august: morning,
      })
    ).toBe("august");
  });

  it("doesn't count a song that was only in reserve", () => {
    expect(
      lastOf([seat("august", "Drums")], {
        august: orderOf("Dawn", "# Backup", "River"),
      })
    ).toBe("never");
  });

  it("says nothing until the order that decides it is read", () => {
    const seats = [seat("august", "Drums"), seat("january", "Drums")];
    expect([
      lastOf(seats, { january: orderOf("River") }),
      lastOf(seats, { august: null, january: orderOf("River") }),
      // The newest one settles it, so older ones needn't be read.
      lastOf(seats, { august: orderOf("River") }),
      lastOf([], {}),
    ]).toStrictEqual(["not known", "not known", "august", "never"]);
  });
});
