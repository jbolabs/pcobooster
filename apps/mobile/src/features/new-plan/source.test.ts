import type { DatedPlan } from "@pcobooster/planning-center-models/new-plan";
import { describe, expect, it } from "vitest";

import { describeSource } from "./source";

const dated = (id: string, day: string, title: string): DatedPlan => ({
  plan: {
    id,
    title,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    sortDate: new Date(`${day}T18:00:00Z`),
  },
  day,
});

const plans = [
  dated("upcoming", "2026-12-27", "Year in review"),
  dated("latest", "2026-12-20", "Carols"),
  dated("older", "2026-12-13", "Advent"),
];
const choices = {
  plans,
  pastPlans: plans.slice(1),
  templates: [{ id: "communion", name: "Communion Sunday" }],
  day: "2027-01-03",
};

describe(describeSource, () => {
  it.each([
    ["nothing", null, { name: "Blank plan", day: null }],
    [
      "a template",
      { kind: "template" as const, id: "communion" },
      { name: "Communion Sunday", day: null },
    ],
    [
      "the suggested plan",
      { kind: "plan" as const, id: "latest" },
      { name: "Most recent", day: "2026-12-20" },
    ],
    [
      "another plan",
      { kind: "plan" as const, id: "older" },
      { name: "Advent", day: "2026-12-13" },
    ],
  ])("names %s", (_case, source, described) => {
    expect(describeSource(source, choices)).toStrictEqual(described);
  });
});
