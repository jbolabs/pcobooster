import { createWindowRosters } from "@pcobooster/client/window-rosters";
import type { PlanWindowHistoryBatch } from "@pcobooster/planning-center-models/candidate-list";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** An answer listing `planIds`, with who is on the plans it read. */
const answer = (
  planIds: string[],
  onPlans: Record<string, string[]>
): PlanWindowHistoryBatch => ({
  plans: planIds.map((id) => ({
    id,
    title: null,
    sortDate: null,
    serviceTypeName: "Sunday",
  })),
  planTimes: [],
  people: Object.entries(onPlans).map(([personId, plans]) => ({
    personId,
    rows: plans.map((planId) => ({
      id: `${personId}-${planId}`,
      planId,
      teamId: "band",
      teamPositionName: "Drums",
      status: "C",
      createdAt: "2026-01-01T00:00:00Z",
      timeIds: [],
      serviceTimeIds: [],
      declineReason: null,
    })),
  })),
  loadedPlanCount: planIds.length,
  deferredPlans: [],
  deferredRanges: [],
});

const rowsOf = ({ people }: PlanWindowHistoryBatch) =>
  Object.fromEntries(
    people.map(({ personId, rows }) => [personId, rows.map(({ id }) => id)])
  );

/** Ana is on both Sundays, Ben on the second. */
const readTwoSundays = () => {
  const rosters = createWindowRosters();
  rosters
    .startRead()
    .complete(
      "sunday",
      answer(["dec-27", "jan-3"], { ana: ["dec-27", "jan-3"], ben: ["jan-3"] })
    );
  return rosters;
};

describe(createWindowRosters, () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-26T18:00:00Z") });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("fills in the rosters the API left out, in the order it lists the plans", () => {
    const read = readTwoSundays().startRead();

    expect({
      sunday: read.knownPlanIds("sunday"),
      youth: read.knownPlanIds("youth"),
      rows: rowsOf(
        read.complete(
          "sunday",
          answer(["jan-3", "jan-10"], { ana: ["jan-10"], cy: ["jan-10"] })
        )
      ),
    }).toStrictEqual({
      sunday: ["dec-27", "jan-3"],
      youth: [],
      rows: {
        ana: ["ana-jan-3", "ana-jan-10"],
        cy: ["cy-jan-10"],
        ben: ["ben-jan-3"],
      },
    });
  });

  it("goes by the answer when the API read a known roster anyway", () => {
    const read = readTwoSundays().startRead();

    expect(
      rowsOf(read.complete("sunday", answer(["jan-3"], { cy: ["jan-3"] })))
    ).toStrictEqual({ cy: ["cy-jan-3"] });
  });

  it("asks again for a plan someone was scheduled on, and only for that one", () => {
    const rosters = readTwoSundays();
    rosters.forget("jan-3");

    expect(rosters.startRead().knownPlanIds("sunday")).toStrictEqual([
      "dec-27",
    ]);
  });

  it("doesn’t keep a roster whose read began before the plan changed", () => {
    const rosters = createWindowRosters();
    const read = rosters.startRead();
    rosters.forget("jan-3");
    read.complete(
      "sunday",
      answer(["dec-27", "jan-3"], { ana: ["dec-27", "jan-3"] })
    );

    expect(rosters.startRead().knownPlanIds("sunday")).toStrictEqual([
      "dec-27",
    ]);
  });

  it("reads a roster again five minutes after it was read, however often it was reused", () => {
    const rosters = readTwoSundays();
    vi.advanceTimersByTime(4 * 60 * 1000);
    rosters
      .startRead()
      .complete("sunday", answer(["jan-3", "jan-10"], { cy: ["jan-10"] }));
    vi.advanceTimersByTime(2 * 60 * 1000);

    expect(rosters.startRead().knownPlanIds("sunday")).toStrictEqual([
      "jan-10",
    ]);
  });
});
