import {
  songPlaceInOrder,
  songPlaceOf,
  withSongsPlaced,
} from "@pcobooster/planning-center-models/song-place";
import type {
  PlanItem,
  PlanTime,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const row = (title: string, fields: Partial<PlanItem> = {}): PlanItem => ({
  id: title,
  title,
  itemType: "item",
  sequence: 0,
  servicePosition: "during",
  length: 300,
  description: "",
  htmlDetails: "",
  customArrangementSequence: [],
  song: null,
  arrangement: null,
  key: null,
  layout: null,
  ...fields,
});
const header = (title: string) => row(title, { itemType: "header" });
const song = (title: string) => row(title, { itemType: "song" });
const order = (...items: PlanItem[]) =>
  items.map((item, index) => ({ ...item, sequence: index + 1 }));

const service = (id: string, startsAt: string): PlanTime => ({
  id,
  name: "",
  startsAt: new Date(startsAt),
  endsAt: null,
  timeType: "service",
  teamReminders: [],
  assignedTeamIds: [],
  assignedPositionIds: [],
  splitTeamRehearsalAssignmentIds: [],
});
const morning = service("morning", "2026-12-27T18:00:00Z");
const evening = service("evening", "2026-12-28T02:00:00Z");
const oneService = { times: [morning], timeId: null };

const twoServices = order(
  header("Morning service"),
  song("Kindle"),
  row("Sermon"),
  header("Evening service"),
  song("Harbor"),
  row("Prayer"),
  header("Backup"),
  song("Lantern")
);

describe(songPlaceInOrder, () => {
  it("follows the last song of the whole order, ahead of the backups", () => {
    expect(songPlaceInOrder(twoServices)).toStrictEqual({
      afterItemId: "Harbor",
    });
  });

  it("stays ahead of what follows the service when there is no song yet", () => {
    expect(
      songPlaceInOrder(
        order(row("Welcome"), row("Lobby music", { servicePosition: "post" }))
      )
    ).toStrictEqual({ afterItemId: "Welcome" });
  });
});

describe(songPlaceOf, () => {
  it("follows the last song, not the backups or what comes after the service", () => {
    expect(
      songPlaceOf(
        order(
          song("Kindle"),
          song("Harbor"),
          row("Sermon"),
          { ...song("Walk out"), servicePosition: "post" },
          header("Backup"),
          song("Lantern")
        ),
        oneService
      )
    ).toStrictEqual({ afterItemId: "Harbor" });
  });

  it("starts under a template’s first header for songs", () => {
    const template = order(
      { ...song("Vocal warm-up"), length: 0 },
      header("*** MORNING SERVICE ***"),
      header("Call to worship"),
      header("Worship set (4 songs)"),
      row("Prayer"),
      header("Closing song"),
      header("************"),
      header("*** EVENING WORSHIP SERVICE ***"),
      row("Opening prayer"),
      header("Praise"),
      row("Sermon"),
      header("New songs we will learn")
    );
    const times = [morning, evening];
    expect([
      songPlaceInOrder(template),
      ...["morning", "evening"].map((timeId) =>
        songPlaceOf(template, { times, timeId })
      ),
    ]).toStrictEqual([
      { afterItemId: "Worship set (4 songs)" },
      { afterItemId: "Worship set (4 songs)" },
      { afterItemId: "Praise" },
    ]);
  });

  it("ends the service when it has no songs yet, nor a header for them", () => {
    const places = [
      order(header("Welcome"), row("Sermon"), header("Backup"), song("Kindle")),
      order(row("Sermon"), header("*****")),
      order({ ...song("Scales"), length: 0 }, header("Worship")),
      order(header("Backup"), song("Kindle")),
      [],
    ].map((items) => songPlaceOf(items, oneService).afterItemId);
    expect(places).toStrictEqual(["Sermon", "Sermon", "Worship", null, null]);
  });

  it("goes in the service chosen, or the first", () => {
    const times = [morning, evening];
    const places = ["morning", "evening", null].map(
      (timeId) => songPlaceOf(twoServices, { times, timeId }).afterItemId
    );
    expect(places).toStrictEqual(["Kindle", "Harbor", "Kindle"]);
  });
});

describe(withSongsPlaced, () => {
  it("keeps several songs together and in order", () => {
    const placed = withSongsPlaced(
      twoServices,
      [song("First"), song("Second")],
      { times: [morning, evening], timeId: "evening" }
    );
    expect(placed.map(({ title }) => title)).toStrictEqual([
      "Morning service",
      "Kindle",
      "Sermon",
      "Evening service",
      "Harbor",
      "First",
      "Second",
      "Prayer",
      "Backup",
      "Lantern",
    ]);
  });

  it("starts after the row picked, unless it has left the plan", () => {
    const placed = ["Sermon", "Removed"].map((afterItemId) =>
      withSongsPlaced(
        order(song("Kindle"), row("Sermon"), row("Prayer")),
        [song("First"), song("Second")],
        { times: [], timeId: null, afterItemId }
      ).map(({ title }) => title)
    );
    expect(placed).toStrictEqual([
      ["Kindle", "Sermon", "First", "Second", "Prayer"],
      ["Kindle", "First", "Second", "Sermon", "Prayer"],
    ]);
  });
});
