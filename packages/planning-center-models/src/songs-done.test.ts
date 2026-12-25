import type { PastOrderOf } from "@pcobooster/planning-center-models/past-songs";
import type {
  PastSeat,
  SongPast,
} from "@pcobooster/planning-center-models/song-newcomers";
import {
  needsSongs,
  songsDoneBy,
  songsDoneLabel,
  songsSung,
} from "@pcobooster/planning-center-models/songs-done";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const ORG = "America/Los_Angeles";
const TODAY = "2026-06-10";

const itemsOf = (...titles: string[]): PlanItem[] =>
  titles.map((title, index) => ({
    id: `${title}-${index}`,
    title,
    itemType: title === "Backup" ? "header" : "song",
    sequence: index + 1,
    servicePosition: "during",
    length: 300,
    description: "",
    htmlDetails: "",
    customArrangementSequence: [],
    song:
      title === "Backup"
        ? null
        : { id: title, title, author: "", themes: "", lastScheduledAt: null },
    arrangement: null,
    key: null,
    layout: null,
  }));

const pastOf = (
  plans: Record<string, string>,
  truncated = false
): SongPast => ({
  truncated,
  entries: Object.entries(plans).map(([planId, day]) => ({
    planId,
    sortDate: new Date(`${day}T17:00:00Z`),
  })),
});

const seat = (planId: string, positionName = "Drums"): PastSeat => ({
  planId,
  teamName: "Band",
  positionName,
});

const histories = new Map([
  ["Grace", pastOf({ march: "2026-03-01", may: "2026-05-03" })],
  ["Mercy", pastOf({ may: "2026-05-03", july: "2026-07-05" })],
  ["Anchor", pastOf({})],
]);

/** An order that is one service, and has every song. */
const everySong: PastOrderOf = () =>
  ["Grace", "Mercy", "Anchor"].map((songId) => ({ songId, half: null }));

const twoServices: PastOrderOf = () => [
  { songId: "Grace", half: "am" },
  { songId: "Mercy", half: "pm" },
];

const datesOf = (
  seats: readonly PastSeat[],
  titles: readonly string[],
  orderOf: PastOrderOf
) => {
  const sung = songsSung(itemsOf(...titles), histories, TODAY, ORG);
  return sung === null
    ? null
    : (songsDoneBy(sung, seats, orderOf)?.map(
        ({ title, last }) =>
          `${title} ${last?.toISOString().slice(0, 10) ?? "never"}`
      ) ?? null);
};

/** Each song with the day they last did it, as "Grace 2026-05-03". */
const doneBy = (seats: readonly PastSeat[], ...titles: string[]) =>
  datesOf(seats, titles, everySong);

describe("the songs someone who could step in has done", () => {
  it("gives the last day they were down for each", () => {
    expect(
      doneBy([seat("march"), seat("may")], "Grace", "Mercy", "Anchor")
    ).toStrictEqual(["Grace 2026-05-03", "Mercy 2026-05-03", "Anchor never"]);
    expect(doneBy([seat("march")], "Grace", "Mercy")).toStrictEqual([
      "Grace 2026-03-01",
      "Mercy never",
    ]);
  });

  it("counts singing it, but not running the camera or a plan still ahead", () => {
    expect(doneBy([seat("may", "Alto")], "Grace")).toStrictEqual([
      "Grace 2026-05-03",
    ]);
    expect(
      doneBy([seat("may", "Camera"), seat("july")], "Grace", "Mercy")
    ).toStrictEqual(["Grace never", "Mercy never"]);
  });

  it("counts only the songs of the service they played", () => {
    const evening = [seat("may", "Drums PM")];
    expect(datesOf(evening, ["Grace", "Mercy"], twoServices)).toStrictEqual([
      "Grace never",
      "Mercy 2026-05-03",
    ]);
  });

  it("says nothing until the orders are read, and asks for all it needs", () => {
    const asked: string[] = [];
    const unread: PastOrderOf = (planId) => {
      asked.push(planId);
      return planId === "may" ? undefined : [];
    };
    const seats = [seat("march"), seat("may")];
    expect(datesOf(seats, ["Grace", "Mercy"], unread)).toBeNull();
    expect(asked).toStrictEqual(["may", "may"]);
  });

  it("counts a song once, and none kept in reserve", () => {
    expect(
      doneBy([seat("may")], "Grace", "Grace", "Backup", "Mercy")
    ).toStrictEqual(["Grace 2026-05-03"]);
  });

  it.each([
    ["nobody sang any of them this year", ["Anchor"]],
    ["one song's past isn't read", ["Grace", "Unread"]],
    ["there are no songs", []],
  ])("says nothing when %s", (_why, titles) => {
    expect(doneBy([seat("may")], ...titles)).toBeNull();
  });

  it("says nothing when a song's past was cut short", () => {
    const cut = new Map([["Grace", pastOf({ may: "2026-05-03" }, true)]]);
    expect(songsSung(itemsOf("Grace"), cut, TODAY, ORG)).toBeNull();
  });

  it("puts the count in words", () => {
    const last = new Date("2026-05-03T17:00:00Z");
    const grace = { songId: "Grace", title: "Grace", last };
    const mercy = { songId: "Mercy", title: "Mercy", last: null };
    expect(songsDoneLabel([grace, mercy])).toBe("1 of 2 songs");
    expect(songsDoneLabel([mercy])).toBe("0 of 1 song");
  });

  it.each([
    ["Drums", "Band", true],
    ["Alto", "Vocals", true],
    ["Leader-Am", "Worship", true],
    ["Sound", "Production", false],
    ["Coffee", "Hospitality", false],
  ])("%s on %s needs the songs: %s", (position, team, expected) => {
    expect(needsSongs(position, team)).toBe(expected);
  });
});
