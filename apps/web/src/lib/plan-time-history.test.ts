import type { EditablePlanTime } from "@pcobooster/planning-center-models/plan-time-edits";
import { describe, expect, it } from "vitest";

import { lastTimeUndo } from "@/lib/plan-time-history";
import type { TimeChange } from "@/lib/plan-time-history";

const rehearsal: EditablePlanTime = {
  name: "Rehearsal",
  timeType: "rehearsal",
  startDate: "2027-01-02",
  startTime: "18:00",
  endDate: "2027-01-02",
  endTime: "20:00",
  assignedTeamIds: ["band"],
  assignedPositionIds: [],
  assignedPlanPersonIds: [],
};
const later = { ...rehearsal, startTime: "18:30" };
const moved: TimeChange = {
  kind: "edit",
  timeId: "1",
  from: rehearsal,
  to: later,
};
const added: TimeChange = { kind: "add", timeId: "2" };

describe(lastTimeUndo, () => {
  it("puts back what the last edit changed", () => {
    const now = new Map([["1", later]]);
    expect(lastTimeUndo([moved], now)?.undo).toStrictEqual({
      kind: "edit",
      timeId: "1",
      edit: { ...later, startTime: "18:00" },
    });
  });

  it("keeps a field changed since by someone else", () => {
    const now = new Map([["1", { ...later, name: "Band rehearsal" }]]);
    expect(lastTimeUndo([moved], now)?.undo).toMatchObject({
      edit: { name: "Band rehearsal", startTime: "18:00" },
    });
  });

  it("passes over a change to a time that is gone", () => {
    const now = new Map([["1", later]]);
    expect(lastTimeUndo([moved, added], now)).toMatchObject({
      undo: { kind: "edit", timeId: "1" },
      rest: [],
    });
  });

  it("brings back a removed time before older changes", () => {
    const removed: TimeChange = {
      kind: "remove",
      timeId: "2",
      restore: () => {
        // The toast's Undo, which this test doesn't press.
      },
    };
    const now = new Map([["1", later]]);
    expect(lastTimeUndo([moved, removed], now)).toMatchObject({
      undo: { kind: "remove", timeId: "2" },
      rest: [{ kind: "edit", timeId: "1" }],
    });
  });
});
