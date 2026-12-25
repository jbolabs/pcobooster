import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

import { staffingNeed, weekPlans } from "./week-staffing";

const TIME_ZONE = "America/Los_Angeles";
const TODAY = "2026-10-01";

const row = (planId: string, sortDate: string): ServicePlanRow => ({
  serviceTypeId: "1101",
  serviceTypeName: "Sunday Gathering",
  serviceTypeSequence: 0,
  planId,
  planTitle: "",
  seriesTitle: null,
  seriesId: null,
  sortDate: new Date(sortDate),
});

const team = (counts: {
  open?: number;
  pending?: number;
  declined?: number;
}): TeamPositionGroup => ({
  teamId: "band",
  teamName: "Band",
  positions: [
    {
      id: "keys",
      teamId: "band",
      name: "Keys",
      neededCount: counts.open ?? 0,
      filledPendingCount: counts.pending ?? 0,
      filledPeople: Array.from(
        { length: counts.declined ?? 0 },
        (_, index) => ({
          id: `p${index}`,
          planPersonId: `pp${index}`,
          name: "Avery",
          status: "pending" as const,
          rawStatus: "D",
          notification: null,
        })
      ),
    },
  ],
});

describe("this week's staffing", () => {
  it("covers a week of the organization's days", () => {
    expect(
      weekPlans(
        [
          // Wednesday evening in Los Angeles, already Thursday in UTC.
          row("yesterday", "2026-10-01T02:00:00.000Z"),
          row("sunday", "2026-10-04T16:00:00.000Z"),
          // Thursday Oct 8, 8 PM in Los Angeles: Friday in UTC.
          row("thursday", "2026-10-09T03:00:00.000Z"),
          row("later", "2026-10-11T16:00:00.000Z"),
        ],
        TIME_ZONE,
        TODAY
      ).map((plan) => plan.planId)
    ).toStrictEqual(["sunday", "thursday"]);
  });

  it("reads at most six plans, the soonest", () => {
    const many = Array.from({ length: 9 }, (_, index) =>
      row(`plan-${index}`, "2026-10-04T16:00:00.000Z")
    );
    expect(weekPlans(many, TIME_ZONE, TODAY)).toHaveLength(6);
  });

  it("names the most pressing need across a plan's teams", () => {
    expect(
      staffingNeed([team({ open: 2, pending: 4 }), team({ open: 1 })])
    ).toStrictEqual({ label: "3 open", tone: "declined" });
    expect(
      staffingNeed([team({ declined: 1, open: 3, pending: 4 })])
    ).toStrictEqual({
      label: "1 declined",
      tone: "declined",
    });
    expect(staffingNeed([team({ pending: 4 })])).toStrictEqual({
      label: "4 pending",
      tone: "pending",
    });
    expect(staffingNeed([team({})])).toBeNull();
  });
});
