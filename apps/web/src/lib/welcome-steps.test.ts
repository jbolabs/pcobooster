import type { PlanningCenterAccessSnapshot } from "@pcobooster/planning-center-models/access";
import { describe, expect, it } from "vitest";

import { plansAnyService } from "@/lib/welcome-steps";

type GrantedServices = Extract<
  PlanningCenterAccessSnapshot["services"],
  { status: "granted" }
>;

const access = (
  overrides: Partial<GrantedServices>
): PlanningCenterAccessSnapshot => ({
  services: {
    status: "granted",
    organizationAdministrator: false,
    planLevel: "Scheduled Viewer",
    maxPlanLevel: "Scheduled Viewer",
    songLevel: null,
    canViewAllPeople: false,
    ledTeamCount: 0,
    serviceTypes: [
      { id: "sunday", name: "Sunday", level: null },
      { id: "youth", name: "Youth", level: null },
    ],
    ...overrides,
  },
  people: { status: "none" },
});

describe(plansAnyService, () => {
  it("welcomes someone who only serves as a volunteer", () => {
    expect(plansAnyService(access({}))).toBeFalsy();
  });

  it("welcomes someone who edits one service as a planner", () => {
    expect(
      plansAnyService(
        access({
          serviceTypes: [
            { id: "sunday", name: "Sunday", level: null },
            { id: "youth", name: "Youth", level: "Editor" },
          ],
        })
      )
    ).toBeTruthy();
  });

  it("welcomes a team leader who schedules as a planner", () => {
    expect(
      plansAnyService(access({ planLevel: "Scheduler", ledTeamCount: 1 }))
    ).toBeTruthy();
  });
});
