import { repeatPlanTime } from "@pcobooster/planning-center-models/repeat-plan-time";
import type {
  PlanTime,
  PlanTimeType,
} from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

const ZONE = "America/Los_Angeles";

const time = (
  id: string,
  startsAt: string,
  endsAt: string | null,
  name = "Rehearsal",
  timeType: PlanTimeType = "rehearsal"
): PlanTime => ({
  id,
  name,
  startsAt: new Date(startsAt),
  endsAt: endsAt === null ? null : new Date(endsAt),
  timeType,
  teamReminders: [],
  assignedTeamIds: [],
  assignedPositionIds: [],
  splitTeamRehearsalAssignmentIds: [],
});

/** Thursday, March 4, 6:30 to 8:30 PM in Los Angeles, before Sunday the 7th. */
const thursday = time("a", "2027-03-05T02:30:00Z", "2027-03-05T04:30:00Z");
const march7 = {
  sortDate: new Date("2027-03-07T17:00:00Z"),
  times: [thursday],
};
/** The clocks have gone forward by this Sunday's Thursday. */
const march21 = (...times: PlanTime[]) => ({
  sortDate: new Date("2027-03-21T16:00:00Z"),
  times,
});

describe(repeatPlanTime, () => {
  it("adds it to a plan without one, at the same hour after the clocks change", () => {
    expect(repeatPlanTime(thursday, march7, march21(), ZONE)).toStrictEqual({
      kind: "add",
      startsAt: new Date("2027-03-19T01:30:00Z"),
      endsAt: new Date("2027-03-19T03:30:00Z"),
    });
  });

  it("changes the plan’s own time of that name and type", () => {
    const own = time("b", "2027-03-19T02:00:00Z", null, "rehearsal ");
    const service = time(
      "c",
      "2027-03-21T16:00:00Z",
      null,
      "Rehearsal",
      "service"
    );
    expect(
      repeatPlanTime(thursday, march7, march21(service, own), ZONE)
    ).toStrictEqual({
      kind: "change",
      time: own,
      startsAt: new Date("2027-03-19T01:30:00Z"),
      endsAt: new Date("2027-03-19T03:30:00Z"),
    });
  });

  it("knows a plan that already has it", () => {
    const own = time("b", "2027-03-19T01:30:00Z", "2027-03-19T03:30:00Z");
    expect(repeatPlanTime(thursday, march7, march21(own), ZONE)).toStrictEqual({
      kind: "same",
      time: own,
    });
  });

  it("pairs times of one name in their order, and guesses at none", () => {
    const sunday = time("d", "2027-03-07T15:00:00Z", null);
    const from = { ...march7, times: [sunday, thursday] };
    const first = time("e", "2027-03-19T02:00:00Z", null);
    const second = time("f", "2027-03-21T15:00:00Z", null);
    const third = time("g", "2027-03-21T15:30:00Z", null);
    const pairs = [
      march21(second, first),
      march21(first),
      march21(first, second, third),
    ].map((to) => {
      const repeated = repeatPlanTime(sunday, from, to, ZONE);
      return repeated.kind === "change" ? repeated.time.id : repeated.kind;
    });
    // Sunday at 7 AM is 14:00Z once the clocks have changed.
    expect(pairs).toStrictEqual(["f", "add", "unclear"]);
  });
});
