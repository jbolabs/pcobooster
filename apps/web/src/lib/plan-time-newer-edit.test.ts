import type { EditablePlanTime } from "@pcobooster/planning-center-models/plan-time-edits";
import { describe, expect, it } from "vitest";

import { newerPlanTimeEdit } from "@/lib/plan-time-newer-edit";

const rehearsal: EditablePlanTime = {
  name: "Band rehearsal",
  timeType: "rehearsal",
  startDate: "2027-01-07",
  startTime: "19:00",
  endDate: "2027-01-07",
  endTime: "20:30",
  assignedTeamIds: [],
  assignedPositionIds: [],
  assignedPlanPersonIds: [],
};
const sent: EditablePlanTime = { ...rehearsal, timeType: "other" };

describe(newerPlanTimeEdit, () => {
  it("keeps a name typed while the type was saving", () => {
    expect(
      newerPlanTimeEdit({ ...sent, name: "Band and choir" }, sent, sent)
    ).toStrictEqual({
      name: "Band and choir",
      timeType: "other",
      startDate: "2027-01-07",
      startTime: "19:00",
      endDate: "2027-01-07",
      endTime: "20:30",
      assignedTeamIds: [],
      assignedPositionIds: [],
      assignedPlanPersonIds: [],
    });
  });

  it("takes back only what was refused", () => {
    expect(
      newerPlanTimeEdit({ ...sent, name: "Band and choir" }, sent, rehearsal)
    ).toMatchObject({ name: "Band and choir", timeType: "rehearsal" });
  });

  it("has nothing left when nothing was typed since", () => {
    expect(newerPlanTimeEdit(sent, sent, sent)).toBeNull();
  });
});
