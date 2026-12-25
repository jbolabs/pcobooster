import { describe, expect, it } from "vitest";

import {
  currentServiceTimes,
  knowOwnTime,
  knowOwnTimeChange,
  knowOwnTimeRemoval,
  lookAtTimes,
  removedTimeNotes,
  seeTimes,
  serviceTimeNotes,
  timeChangeNote,
  withSeenTimes,
  withOwnTimes,
} from "./seen-times";
import type { SeenTimes } from "./seen-times";
import type { PlanTime } from "./types";

const PACIFIC = "America/Los_Angeles";
const TUESDAY = "2026-12-22";
const WEDNESDAY = "2026-12-23";
const THURSDAY = "2026-12-24";

const planTime = (
  id: string,
  startsAt: string,
  overrides: Partial<PlanTime> = {}
): PlanTime => ({
  id,
  name: "",
  startsAt: new Date(startsAt),
  endsAt: null,
  timeType: "rehearsal",
  teamReminders: [],
  assignedTeamIds: [],
  assignedPositionIds: [],
  splitTeamRehearsalAssignmentIds: [],
  ...overrides,
});

/** 7 PM Pacific on Thursday, already Friday in UTC. */
const AT_SEVEN = planTime("band", "2026-12-25T03:00:00Z");
const AT_SIX_THIRTY = planTime("band", "2026-12-25T02:30:00Z");
const DAY_BEFORE = planTime("band", "2026-12-24T03:00:00Z");
const SERVICE = planTime("nine", "2026-12-27T17:00:00Z", {
  timeType: "service",
});

const noteOf = (seen: SeenTimes, id = "band") =>
  timeChangeNote(seen[id], PACIFIC);

describe("times since the last look", () => {
  it("says where a time moved from, for the rest of that day", () => {
    const first = seeTimes(undefined, [AT_SEVEN], TUESDAY);
    const moved = seeTimes(first, [AT_SIX_THIRTY], WEDNESDAY);
    expect([
      noteOf(first),
      noteOf(moved),
      noteOf(seeTimes(moved, [AT_SIX_THIRTY], WEDNESDAY)),
      noteOf(seeTimes(moved, [DAY_BEFORE], WEDNESDAY)),
      noteOf(seeTimes(moved, [AT_SEVEN], WEDNESDAY)),
      noteOf(seeTimes(moved, [AT_SIX_THIRTY], THURSDAY)),
    ]).toStrictEqual([
      null,
      "Moved from 7:00 PM",
      "Moved from 7:00 PM",
      "Moved from Thu, Dec 24, 7:00 PM",
      null,
      null,
    ]);
  });

  it("names an added time, and one removed for the day that is first seen", () => {
    const first = seeTimes(undefined, [SERVICE], TUESDAY);
    const added = seeTimes(first, [SERVICE, AT_SEVEN], WEDNESDAY);
    const removed = seeTimes(added, [SERVICE], WEDNESDAY);
    expect([
      noteOf(added),
      removedTimeNotes(removed, PACIFIC).map(({ text }) => text),
      removedTimeNotes(seeTimes(removed, [SERVICE], THURSDAY), PACIFIC),
    ]).toStrictEqual(["Added", ["Rehearsal on Thu, Dec 24 was removed"], []]);
  });

  it("tells someone only about the times they are on", () => {
    const own = {
      serviceTimes: [new Date("2026-12-27T17:00:00Z")],
      otherTimeIds: ["band"],
    };
    const known = withOwnTimes(
      seeTimes(
        undefined,
        [SERVICE, AT_SEVEN, planTime("choir", "2026-12-23T03:00:00Z")],
        TUESDAY
      ),
      own
    );
    // Their schedule may be read a moment before the plan, and still say 9:00.
    const later = withOwnTimes(
      seeTimes(
        known,
        [
          planTime("nine", "2026-12-27T17:30:00Z", { timeType: "service" }),
          planTime("noon", "2026-12-27T20:00:00Z", { timeType: "service" }),
        ],
        WEDNESDAY
      ),
      own
    );
    expect([
      currentServiceTimes(own.serviceTimes, later),
      serviceTimeNotes(later, PACIFIC).map(({ text }) => text),
      removedTimeNotes(later, PACIFIC, ({ isTheirs }) => isTheirs).map(
        ({ text }) => text
      ),
    ]).toStrictEqual([
      [new Date("2026-12-27T17:30:00Z")],
      ["9:30 AM service moved from 9:00 AM"],
      ["Rehearsal on Thu, Dec 24 was removed"],
    ]);
  });

  it("keeps the person’s own changes out, and everyone else’s in", () => {
    const first = seeTimes(undefined, [SERVICE, AT_SEVEN], TUESDAY);
    const moved = seeTimes(
      knowOwnTime(first, AT_SIX_THIRTY),
      [AT_SIX_THIRTY],
      WEDNESDAY
    );
    const removed = seeTimes(
      knowOwnTimeRemoval(first, "nine"),
      [AT_SIX_THIRTY],
      WEDNESDAY
    );
    expect([
      noteOf(moved),
      removedTimeNotes(moved, PACIFIC).map(({ text }) => text),
      noteOf(removed),
      removedTimeNotes(removed, PACIFIC),
    ]).toStrictEqual([
      null,
      ["Service on Sun, Dec 27 was removed"],
      "Moved from 7:00 PM",
      [],
    ]);
  });

  it("leaves someone else’s move marked when the person only renames the time", () => {
    const first = seeTimes(undefined, [AT_SEVEN, SERVICE], TUESDAY);
    const moved = seeTimes(first, [AT_SIX_THIRTY, SERVICE], WEDNESDAY);
    const before = [AT_SIX_THIRTY, SERVICE];
    const later = { ...SERVICE, startsAt: new Date("2026-12-27T17:30:00Z") };
    const renamed = [{ ...AT_SIX_THIRTY, name: "Full band" }, later];
    const added = planTime("sound", "2026-12-27T16:00:00Z");
    const own = seeTimes(
      knowOwnTimeChange(moved, before, [...renamed, added]),
      [...renamed, added],
      WEDNESDAY
    );
    const removed = seeTimes(
      knowOwnTimeChange(own, renamed, [later]),
      [later, added],
      WEDNESDAY
    );
    expect([
      noteOf(own),
      noteOf(own, "nine"),
      noteOf(own, "sound"),
      removedTimeNotes(removed, PACIFIC),
    ]).toStrictEqual(["Moved from 7:00 PM", null, null, []]);
  });

  it("has nothing new to keep when a cache reorders the same times", () => {
    const first = seeTimes(undefined, [AT_SEVEN, SERVICE], TUESDAY);
    const plans = [{ planId: "sunday", times: first }];
    const isKept = (times: PlanTime[]) =>
      withSeenTimes(plans, "sunday", seeTimes(undefined, times, TUESDAY)) ===
      plans;
    expect([
      isKept([SERVICE, AT_SEVEN]),
      isKept([SERVICE, AT_SIX_THIRTY]),
    ]).toStrictEqual([true, false]);
  });

  it("shows a service where the person moved it while their schedule lags behind", () => {
    const own = { serviceTimes: [SERVICE.startsAt], otherTimeIds: [] };
    const first = lookAtTimes(undefined, [SERVICE], TUESDAY, own);
    const atEight = { ...SERVICE, startsAt: new Date("2026-12-27T16:00:00Z") };
    const moved = lookAtTimes(
      knowOwnTimeChange(first, [SERVICE], [atEight]),
      [atEight],
      TUESDAY,
      own
    );
    expect([
      currentServiceTimes(own.serviceTimes, moved),
      serviceTimeNotes(moved, PACIFIC),
    ]).toStrictEqual([[new Date("2026-12-27T16:00:00Z")], []]);
  });
});
