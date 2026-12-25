import { describe, expect, it } from "vitest";

import { rosterAccess } from "./access";

describe("roster access", () => {
  it("allows scheduling while access loads", () => {
    const loading = rosterAccess(undefined, "service", false);
    expect(loading.canSchedule).toBeTruthy();
    expect(loading.canScheduleTeam("band")).toBeTruthy();
    expect(loading.notice).toBeNull();
  });

  it("turns scheduling off in the demo, even while access loads", () => {
    const demo = rosterAccess(undefined, "service", true);
    expect(demo.canSchedule).toBeFalsy();
    expect(demo.canScheduleTeam("band")).toBeFalsy();
    expect(demo.notice).toStrictEqual({
      title: "Read-only demo",
      message: "Explore freely. Scheduling changes are turned off in the demo.",
    });
  });

  it("explains why scheduling is unavailable", () => {
    const access = rosterAccess(
      { services: { status: "none" }, people: { status: "none" } },
      "service",
      false
    );
    expect(access.canSchedule).toBeFalsy();
    expect(access.canScheduleTeam("band")).toBeFalsy();
    expect(access.notice).toStrictEqual({
      title: "View only",
      message:
        "Your Planning Center access here is limited. Scheduling needs Scheduler (for teams you lead) or Editor.",
    });
  });

  it("lets a Scheduler change only the teams they lead", () => {
    const access = rosterAccess(
      {
        services: {
          status: "granted",
          organizationAdministrator: false,
          planLevel: "Scheduler",
          maxPlanLevel: "Scheduler",
          songLevel: "Viewer",
          canViewAllPeople: true,
          ledTeamCount: 1,
          ledTeamIds: ["band"],
          serviceTypes: [{ id: "service", name: "Sunday", level: "Scheduler" }],
        },
        people: { status: "none" },
      },
      "service",
      false
    );
    expect(access.canSchedule).toBeTruthy();
    expect(access.canScheduleTeam("band")).toBeTruthy();
    expect(access.canScheduleTeam("hospitality")).toBeFalsy();
    expect(access.notice?.title).toBe(
      "You can schedule only the teams you lead"
    );
  });
});
