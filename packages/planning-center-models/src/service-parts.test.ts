import {
  serviceLengths,
  servicePartsOf,
} from "@pcobooster/planning-center-models/service-parts";
import type {
  PlanItem,
  PlanTime,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const item = (
  title: string,
  itemType: PlanItem["itemType"],
  sequence: number,
  length: number | null = null
): PlanItem => ({
  id: title,
  title,
  itemType,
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
});

const service = (name: string, start: string, end: string): PlanTime => ({
  id: start,
  name,
  startsAt: new Date(`2026-12-${start}:00Z`),
  endsAt: new Date(`2026-12-${end}:00Z`),
  timeType: "service",
  teamReminders: [],
  assignedTeamIds: [],
  assignedPositionIds: [],
  splitTeamRehearsalAssignmentIds: [],
});

const morning = service("", "27T18:00", "27T19:30");
const evening = service("", "28T02:00", "28T03:00");

/** A plan with a song under each header, after an opening countdown. */
const under = (...headers: string[]): PlanItem[] => [
  item("Countdown", "item", 0, 60),
  ...headers.flatMap((title, index) => [
    item(title, "header", index * 2 + 1),
    item(`Song ${String(index + 1)}`, "song", index * 2 + 2, 300),
  ]),
];

const titlesOf = (items: PlanItem[], times: PlanTime[]) =>
  servicePartsOf(items, times)?.map((part) =>
    part.items.map(({ title }) => title)
  ) ?? null;

describe(servicePartsOf, () => {
  it("splits the order at the header of each service", () => {
    expect(
      titlesOf(under("*** MORNING SERVICE ***", "Message", "P.M. Service"), [
        evening,
        morning,
      ])
    ).toStrictEqual([
      ["Countdown", "*** MORNING SERVICE ***", "Song 1", "Message", "Song 2"],
      ["P.M. Service", "Song 3"],
    ]);
  });

  it("knows a service by its time’s own name, in any language", () => {
    const items = under("Culto matutino", "Culto vespertino");
    const named = [
      { ...morning, name: "Matutino" },
      { ...evening, name: "Vespertino" },
    ];
    const alike = named.map((time) => ({ ...time, name: "Culto" }));
    expect([titlesOf(items, named), titlesOf(items, alike)]).toStrictEqual([
      [
        ["Countdown", "Culto matutino", "Song 1"],
        ["Culto vespertino", "Song 2"],
      ],
      null,
    ]);
  });

  it("changes nothing unless headers and services match one to one", () => {
    const both = [morning, evening];
    expect([
      titlesOf(under("Morning Service", "Evening Service"), [morning]),
      titlesOf(under("Morning Service", "No Evening Service"), both),
      titlesOf(under("First worship set", "Second worship set"), both),
      titlesOf(under("Morning Service", "Morning Service"), both),
      titlesOf(under("Morning", "PM"), both)?.length,
    ]).toStrictEqual([null, null, null, null, 2]);
  });
});

describe(serviceLengths, () => {
  it("measures each service against its own time", () => {
    const items = [
      ...under("Morning Service", "Evening Service"),
      item("Teaching", "item", 9, 3600),
    ];
    const facts = (times: PlanTime[]) =>
      serviceLengths(items, times).map(({ planned, slot }) => [planned, slot]);
    expect([facts([morning, evening]), facts([morning])]).toStrictEqual([
      [
        [360, 5400],
        [3900, 3600],
      ],
      [[4260, 5400]],
    ]);
  });

  it("plans no time for what is kept aside in case it's needed", () => {
    const items = [
      item("Song", "song", 1, 3000),
      item("Back-up songs", "header", 2),
      item("Spare song", "song", 3, 900),
      item("Closing", "header", 4),
      item("Announcements", "item", 5, 600),
    ];
    expect(
      serviceLengths(items, [evening]).map(({ planned, slot }) => [
        planned,
        slot,
      ])
    ).toStrictEqual([[3600, 3600]]);
  });

  it("isn't complete until the order fills half its time", () => {
    const found = [1799, 1800].flatMap((seconds) =>
      serviceLengths([item("Song", "song", 1, seconds)], [evening]).map(
        ({ isComplete }) => isComplete
      )
    );
    expect(found).toStrictEqual([false, true]);
  });
});
