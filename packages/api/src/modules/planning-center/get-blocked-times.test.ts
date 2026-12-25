import { getBlockedTimes } from "@pcobooster/api/modules/planning-center/get-blocked-times";
import { PlanningCenterAccounting } from "@pcobooster/api/planning-center/accounting";
import { PlanningCenterRequestAccounting } from "@pcobooster/api/planning-center/request-accounting";
import {
  PLANNING_CENTER_REQUEST_CAP,
  PROGRESSIVE_REQUEST_BUDGET,
} from "@pcobooster/api/planning-center/request-budget";
import { countedRead } from "@pcobooster/api/testing/planning-center-requests";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

const WINDOW = {
  from: "2027-01-02T17:00:00.000Z",
  to: "2027-02-08T17:00:00.000Z",
};

const oneTime = (id: string, startsAt: string, endsAt: string): PCResource => ({
  type: "Blockout",
  id,
  attributes: {
    reason: "Surgery",
    starts_at: startsAt,
    ends_at: endsAt,
    repeat_frequency: "no_repeat",
    time_zone: "America/Los_Angeles",
  },
});

const weekly = (id: string, repeatUntil: string | null): PCResource => ({
  type: "Blockout",
  id,
  attributes: {
    starts_at: "2026-01-04T17:00:00Z",
    ends_at: "2026-01-04T18:00:00Z",
    repeat_frequency: "every_1",
    repeat_until: repeatUntil,
    time_zone: "America/Los_Angeles",
  },
});

const date = (id: string, day: string): PCResource => ({
  type: "BlockoutDate",
  id,
  attributes: {
    starts_at_utc: `${day}T17:00:00Z`,
    ends_at_utc: `${day}T18:00:00Z`,
  },
});

type Pages = Readonly<Record<string, readonly PCResource[][]>>;

/** Each page is one request; offsets count pages. */
const pageAt = (pages: readonly PCResource[][] | undefined, offset: number) =>
  countedRead({
    data: pages?.[offset] ?? [],
    included: [],
    nextOffset: offset + 1 < (pages?.length ?? 0) ? offset + 1 : null,
  });

const read = async (
  personIds: readonly string[],
  lists: Pages,
  dates: Pages = {}
) =>
  await Effect.runPromise(
    getBlockedTimes(
      { personIds: [...personIds], ...WINDOW },
      {
        people: {
          getPersonBlockoutsPage: (personId, offset) =>
            pageAt(lists[personId], offset),
          getPersonBlockoutDatesPage: (_personId, blockoutId, offset) =>
            pageAt(dates[blockoutId], offset),
        },
      }
    ).pipe(
      Effect.provideService(
        PlanningCenterAccounting,
        new PlanningCenterRequestAccounting({
          requestBudget: PLANNING_CENTER_REQUEST_CAP,
        })
      )
    )
  );

describe(getBlockedTimes, () => {
  it("lists exact hours in the window from every page, without reasons", async () => {
    const { people } = await read(["ana", "ben"], {
      ana: [
        [oneTime("past", "2026-12-01T08:00:00Z", "2026-12-02T07:59:59Z")],
        [oneTime("morning", "2027-01-03T16:00:00Z", "2027-01-03T20:00:00Z")],
      ],
    });
    expect(people).toStrictEqual([
      {
        personId: "ana",
        blocked: [
          {
            startsAt: new Date("2027-01-03T16:00:00Z"),
            endsAt: new Date("2027-01-03T20:00:00Z"),
            timeZone: "America/Los_Angeles",
          },
        ],
      },
      { personId: "ben", blocked: [] },
    ]);
  });

  it("uses a repeating blockout's dates, not its first occurrence, and skips one that ended", async () => {
    const { people } = await read(
      ["ana"],
      { ana: [[weekly("running", null), weekly("ended", "2026-06-01")]] },
      {
        running: [
          [date("1", "2026-12-27")],
          [date("2", "2027-01-10"), date("3", "2027-03-07")],
        ],
        ended: [[date("4", "2027-01-17")]],
      }
    );
    expect(people[0]?.blocked).toStrictEqual([
      {
        startsAt: new Date("2027-01-10T17:00:00Z"),
        endsAt: new Date("2027-01-10T18:00:00Z"),
        timeZone: "America/Los_Angeles",
      },
    ]);
  });

  it("defers people past the budget instead of calling them free", async () => {
    const personIds = Array.from({ length: 16 }, (_, index) => `p${index}`);
    const { people, deferredPersonIds } = await read(
      personIds,
      Object.fromEntries(
        personIds.map((id) => [
          id,
          [[weekly(`${id}-a`, null), weekly(`${id}-b`, null)]],
        ])
      )
    );
    expect(people.length).toBeGreaterThan(0);
    expect(people.length * 3).toBeLessThanOrEqual(PROGRESSIVE_REQUEST_BUDGET);
    expect(
      [
        ...people.map(({ personId }) => personId),
        ...deferredPersonIds,
      ].toSorted()
    ).toStrictEqual(personIds.toSorted());
  });

  it("fails when one person needs more pages than a call may read", async () => {
    await expect(
      read(["ana"], { ana: Array.from({ length: 60 }, () => []) })
    ).rejects.toThrow("/services/v2/people/ana/blockouts has more than");
  });
});
