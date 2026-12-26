import type { DatedPlan } from "@pcobooster/planning-center-models/new-plan";
import { rotationSource } from "@pcobooster/planning-center-models/rotation";
import type { Rotation } from "@pcobooster/planning-center-models/rotation";
import { describe, expect, it } from "vitest";

const plan = (day: string, time = "18:00"): DatedPlan => ({
  day,
  plan: {
    id: `${day} ${time}`,
    title: "",
    createdAt: new Date("2026-01-01T00:00:00Z"),
    sortDate: new Date(`${day}T${time}:00Z`),
  },
});

/** Every Sunday from October to the end of 2026 but Christmas week, latest first. */
const SUNDAYS = [
  "2026-12-20",
  "2026-12-13",
  "2026-12-06",
  "2026-11-29",
  "2026-11-22",
  "2026-11-15",
  "2026-11-08",
  "2026-11-01",
  "2026-10-25",
  "2026-10-18",
  "2026-10-11",
  "2026-10-04",
].map((day) => plan(day));

const sourceDay = (day: string, rotation: Rotation, reachWeeks?: number) =>
  rotationSource(plan(day), SUNDAYS, rotation, reachWeeks)?.day ?? null;

describe(rotationSource, () => {
  it("finds the plan a whole turn earlier", () => {
    expect(
      ["2026-12-27", "2027-01-03", "2027-01-10"].map((day) =>
        sourceDay(day, "4")
      )
    ).toStrictEqual(["2026-11-29", "2026-12-06", "2026-12-13"]);
  });

  it("goes back another turn when the last one is still ahead or had no plan", () => {
    // Two weeks before January 10 is December 27, which isn't among the past plans.
    expect(sourceDay("2027-01-10", "2")).toBe("2026-12-13");
  });

  it("reaches back over the turns still ahead for a day months away", () => {
    // Four turns of four weeks before March 28 is December 6; the three between are still ahead.
    expect({
      usual: sourceDay("2027-03-28", "4"),
      further: sourceDay("2027-03-28", "4", 24),
    }).toStrictEqual({ usual: null, further: "2026-12-06" });
  });

  it("follows the Sunday of the month, whatever the weeks between", () => {
    // First Sundays four weeks apart, then fifth Sundays nine weeks apart.
    expect([
      sourceDay("2027-01-03", "month"),
      sourceDay("2027-01-31", "month"),
    ]).toStrictEqual(["2026-12-06", "2026-11-29"]);
  });

  it("takes the plan at the same time of day when a day has two", () => {
    const morning = plan("2026-12-06", "17:00");
    const evening = plan("2026-12-06", "23:00");
    expect(
      rotationSource(plan("2027-01-03", "23:00"), [morning, evening], "4")?.plan
        .id
    ).toBe("2026-12-06 23:00");
  });

  it("finds nothing at a church with no plans that far back", () => {
    expect([
      rotationSource(plan("2027-01-03"), SUNDAYS.slice(0, 2), "4"),
      sourceDay("2027-01-03", "4"),
    ]).toStrictEqual([null, "2026-12-06"]);
  });
});
