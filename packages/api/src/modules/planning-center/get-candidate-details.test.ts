import { getCandidateDetails } from "@pcobooster/api/modules/planning-center/get-candidate-details";
import type {
  CandidateDetail,
  CandidateDetailsBatch,
  CandidateDetailsDependencies,
  CandidateDetailsInput,
} from "@pcobooster/api/modules/planning-center/get-candidate-details";
import { PlanningCenterAccounting } from "@pcobooster/api/planning-center/accounting";
import type { PlanningCenterPage } from "@pcobooster/api/planning-center/core-client";
import { PlanningCenterRequestAccounting } from "@pcobooster/api/planning-center/request-accounting";
import {
  PLANNING_CENTER_REQUEST_CAP,
  PROGRESSIVE_REQUEST_BUDGET,
} from "@pcobooster/api/planning-center/request-budget";
import { countedRead } from "@pcobooster/api/testing/planning-center-requests";
import { candidateDetailsAdvanced } from "@pcobooster/planning-center-models/candidate-list";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";
import { describe, expect, it, vi } from "vitest";

/** Sunday May 3, 2026, 10:00 UTC. */
const PLAN_DATE = "2026-05-03T10:00:00.000Z";
const PLAN_ID = "plan-selected";
const SERVICE_TYPE_ID = "service-type-1";

const ref = (type: string, id: string) => ({ data: { type, id } });
const refs = (type: string, ids: readonly string[]) => ({
  data: ids.map((id) => ({ type, id })),
});

const planTime = (
  id: string,
  planId: string,
  startsAt: string,
  timeType: "service" | "rehearsal"
): PCResource => ({
  type: "PlanTime",
  id,
  attributes: { starts_at: startsAt, ends_at: startsAt, time_type: timeType },
  relationships: { plan: ref("Plan", planId) },
});

/** A plan `daysFromPlan` days after the selected one, with a service and a rehearsal time. */
const servedPlan = (personId: string, daysFromPlan: number) => {
  const planId = `plan-${personId}-${daysFromPlan}`;
  const serviceAt = new Date(
    Date.parse(PLAN_DATE) + daysFromPlan * 24 * 60 * 60 * 1000
  );
  const rehearsalAt = new Date(serviceAt.getTime() - 2 * 24 * 60 * 60 * 1000);
  const service = planTime(
    `${planId}-service`,
    planId,
    serviceAt.toISOString(),
    "service"
  );
  const rehearsal = planTime(
    `${planId}-rehearsal`,
    planId,
    rehearsalAt.toISOString(),
    "rehearsal"
  );
  const schedule: PCResource = {
    type: "Schedule",
    id: `schedule-${planId}`,
    attributes: {
      sort_date: serviceAt.toISOString(),
      status: "C",
      team_position_name: "Vocals",
      team_name: "Band",
      service_type_name: "Sunday",
    },
    relationships: {
      plan: ref("Plan", planId),
      service_type: ref("ServiceType", SERVICE_TYPE_ID),
      plan_times: refs("PlanTime", [service.id]),
      times: refs("PlanTime", [service.id, rehearsal.id]),
    },
  };
  return { planId, service, rehearsal, schedule };
};

type ServedPlan = ReturnType<typeof servedPlan>;

const weeklyBlockout = (id: string): PCResource => ({
  type: "Blockout",
  id,
  attributes: {
    starts_at: "2026-01-01T00:00:00.000Z",
    ends_at: "2026-01-01T23:59:59.000Z",
    repeat_frequency: "every_1_week",
    repeat_until: null,
    time_zone: "UTC",
    share: false,
  },
});

const blockoutDate = (id: string, day: string): PCResource => ({
  type: "BlockoutDate",
  id,
  attributes: {
    starts_at: `${day}T00:00:00.000Z`,
    ends_at: `${day}T23:59:59.000Z`,
    time_zone: "UTC",
  },
});

type People = CandidateDetailsDependencies["people"];

/** A collection that fits one page. */
const onlyPage = (data: PCResource[]): PlanningCenterPage => ({
  data,
  included: [],
  nextOffset: null,
});

interface PersonFixture {
  readonly plans?: readonly ServedPlan[];
  readonly repeatingBlockouts?: number;
  readonly oneTimeBlockout?: PCResource;
  /** Index of the repeating blockout whose date covers the plan day. */
  readonly coveringBlockout?: number;
}

const createPeople = (
  fixtures: Readonly<Record<string, PersonFixture>>,
  /** The selected plan's own times. */
  ownTimes: PCResource[] = []
) => {
  const planTimesById = new Map([[PLAN_ID, ownTimes]]);
  for (const { plans = [] } of Object.values(fixtures)) {
    for (const plan of plans) {
      planTimesById.set(plan.planId, [plan.service, plan.rehearsal]);
    }
  }
  const people = {
    getPersonBlockoutsPage: vi.fn<People["getPersonBlockoutsPage"]>(
      (personId) => {
        const { repeatingBlockouts = 0, oneTimeBlockout } =
          fixtures[personId] ?? {};
        return countedRead(
          onlyPage([
            ...(oneTimeBlockout === undefined ? [] : [oneTimeBlockout]),
            ...Array.from({ length: repeatingBlockouts }, (_, index) =>
              weeklyBlockout(`${personId}-blockout-${index}`)
            ),
          ])
        );
      }
    ),
    getPersonBlockoutDatesPage: vi.fn<People["getPersonBlockoutDatesPage"]>(
      (personId, blockoutId) => {
        const { coveringBlockout } = fixtures[personId] ?? {};
        const covers =
          blockoutId === `${personId}-blockout-${coveringBlockout}`;
        return countedRead(
          onlyPage(
            covers
              ? [blockoutDate(`${blockoutId}-date`, PLAN_DATE.slice(0, 10))]
              : [blockoutDate(`${blockoutId}-date`, "2026-05-05")]
          )
        );
      }
    ),
    getPersonSchedulesPage: vi.fn<People["getPersonSchedulesPage"]>(
      (personId) => {
        const { plans = [] } = fixtures[personId] ?? {};
        // `include=plan_times` sideloads only service times.
        return countedRead({
          data: plans.map(({ schedule }) => schedule),
          included: plans.map(({ service }) => service),
          nextOffset: null,
        });
      }
    ),
    getPlanPlanTimesPage: vi.fn<People["getPlanPlanTimesPage"]>(({ planId }) =>
      countedRead(onlyPage(planTimesById.get(planId) ?? []))
    ),
  };
  return people;
};

const runCall = async (
  input: CandidateDetailsInput,
  people: People,
  accounting = new PlanningCenterRequestAccounting({
    requestBudget: PLANNING_CENTER_REQUEST_CAP,
  }),
  orgTimeZone = "UTC"
): Promise<{ batch: CandidateDetailsBatch; requests: number }> => {
  const batch = await Effect.runPromise(
    getCandidateDetails(input, {
      people,
      resolveTimeZone: countedRead(orgTimeZone),
    }).pipe(Effect.provideService(PlanningCenterAccounting, accounting))
  );
  return { batch, requests: accounting.requestCount };
};

/** Follows continuations the way the browser does, one Worker invocation per call. */
const loadAll = async (
  input: CandidateDetailsInput,
  people: People
): Promise<{ details: CandidateDetail[]; requests: number[] }> => {
  const { batch, requests } = await runCall(input, people);
  if (!candidateDetailsAdvanced(input.continuation, batch)) {
    throw new Error("Candidate details made no progress");
  }
  if (batch.deferredPersonIds.length === 0) {
    return { details: batch.people, requests: [requests] };
  }
  const rest = await loadAll(
    {
      ...input,
      personIds: batch.deferredPersonIds,
      continuation: batch.continuation,
    },
    people
  );
  return {
    details: [...batch.people, ...rest.details],
    requests: [requests, ...rest.requests],
  };
};

const rehearsalItems = (detail: CandidateDetail | undefined) =>
  detail?.history?.serviceHistory
    .filter((item) => item.timeType === "rehearsal")
    .map((item) => item.id) ?? [];

/** One of the selected plan's own times. */
const timeOf = (
  id: string,
  startsAt: string,
  endsAt: string,
  timeType: "service" | "rehearsal"
): PCResource => {
  const time = planTime(id, PLAN_ID, startsAt, timeType);
  return { ...time, attributes: { ...time.attributes, ends_at: endsAt } };
};

/** Away between two instants on a Pacific calendar. */
const away = (startsAt: string, endsAt: string): PCResource => ({
  type: "Blockout",
  id: "away",
  attributes: {
    starts_at: startsAt,
    ends_at: endsAt,
    time_zone: "America/Los_Angeles",
    repeat_frequency: "no_repeat",
  },
});

describe(getCandidateDetails, () => {
  it("resolves schedule-history rehearsal times plan by plan within the budget, deferring the rest", async () => {
    // 16 people, each serving four plans in the window: far more plan reads than one call allows.
    const fixtures = Object.fromEntries(
      Array.from({ length: 16 }, (_, index) => [
        `p${index}`,
        {
          plans: [-21, -14, -7, 7].map((days) => servedPlan(`p${index}`, days)),
        },
      ])
    );
    const people = createPeople(fixtures);
    const input = {
      personIds: Object.keys(fixtures),
      planId: PLAN_ID,
      serviceTypeId: SERVICE_TYPE_ID,
      date: PLAN_DATE,
      scheduleHistory: true,
    };

    const first = await runCall(input, people);
    const { details, requests } = await loadAll(input, people);

    expect({
      firstCallWithinBudget: first.requests <= PROGRESSIVE_REQUEST_BUDGET,
      firstCallDeferred: first.batch.deferredPersonIds.length > 0,
      everyCallWithinBudget: requests.every(
        (sent) => sent <= PROGRESSIVE_REQUEST_BUDGET
      ),
      reportedRequests: first.batch.requestBudget.planningCenterRequests,
      people: details.length,
      rehearsalsPerPerson: new Set(
        details.map((detail) => rehearsalItems(detail).length)
      ),
    }).toStrictEqual({
      firstCallWithinBudget: true,
      firstCallDeferred: true,
      everyCallWithinBudget: true,
      reportedRequests: first.requests,
      people: 16,
      rehearsalsPerPerson: new Set([4]),
    });
  });

  it("reads schedules from the window start and skips rehearsal reads outside the window", async () => {
    const plans = [servedPlan("p1", -7), servedPlan("p1", 60)];
    const people = createPeople({ p1: { plans } });

    const { batch } = await runCall(
      {
        personIds: ["p1"],
        planId: PLAN_ID,
        serviceTypeId: SERVICE_TYPE_ID,
        date: PLAN_DATE,
        scheduleHistory: true,
      },
      people
    );

    expect({
      schedules: people.getPersonSchedulesPage.mock.calls,
      planReads: people.getPlanPlanTimesPage.mock.calls.map(
        ([{ planId }]) => planId
      ),
      rehearsals: rehearsalItems(batch.people[0]),
    }).toStrictEqual({
      schedules: [["p1", "2026-04-05", 0]],
      planReads: [PLAN_ID, plans[0]?.planId],
      rehearsals: [`${plans[0]?.schedule.id}:${plans[0]?.rehearsal.id}`],
    });
  });

  it.each([false, true])(
    "skips recurring expansion after a covering one-time blockout (history=%s)",
    async (scheduleHistory) => {
      const pastPlan = servedPlan("p1", -7);
      const people = createPeople({
        p1: {
          repeatingBlockouts: 90,
          plans: [pastPlan],
          oneTimeBlockout: {
            ...weeklyBlockout("one-time"),
            attributes: {
              starts_at: "2026-05-03T07:00:00Z",
              ends_at: "2026-05-04T06:59:59Z",
              time_zone: "America/Los_Angeles",
              repeat_frequency: "no_repeat",
            },
          },
        },
        p2: {},
      });
      const { batch, requests } = await runCall(
        {
          personIds: ["p1", "p2"],
          planId: PLAN_ID,
          serviceTypeId: SERVICE_TYPE_ID,
          date: PLAN_DATE,
          scheduleHistory,
        },
        people
      );
      expect(
        batch.people.map(({ personId, isBlockedForDate }) => ({
          personId,
          isBlockedForDate,
        }))
      ).toStrictEqual([
        { personId: "p1", isBlockedForDate: true },
        { personId: "p2", isBlockedForDate: false },
      ]);
      expect(batch.deferredPersonIds).toStrictEqual([]);
      expect(people.getPersonBlockoutDatesPage).not.toHaveBeenCalled();
      expect(requests).toBe(scheduleHistory ? 7 : 4);
      expect(rehearsalItems(batch.people[0])).toStrictEqual(
        scheduleHistory
          ? [`${pastPlan.schedule.id}:${pastPlan.rehearsal.id}`]
          : []
      );
    }
  );

  it("still reads recurring dates when a one-time blockout misses the local plan day", async () => {
    const people = createPeople({
      p1: {
        repeatingBlockouts: 1,
        coveringBlockout: 0,
        oneTimeBlockout: {
          ...weeklyBlockout("one-time"),
          attributes: {
            starts_at: "2026-05-04T07:00:00Z",
            ends_at: "2026-05-05T06:59:59Z",
            time_zone: "America/Los_Angeles",
            repeat_frequency: "no_repeat",
          },
        },
      },
    });
    const { batch, requests } = await runCall(
      {
        personIds: ["p1"],
        planId: PLAN_ID,
        serviceTypeId: SERVICE_TYPE_ID,
        date: PLAN_DATE,
        scheduleHistory: false,
      },
      people
    );
    expect(batch.people[0]?.isBlockedForDate).toBeTruthy();
    expect(people.getPersonBlockoutDatesPage).toHaveBeenCalledExactlyOnceWith(
      "p1",
      "p1-blockout-0",
      0
    );
    expect(requests).toBe(4);
  });

  it("makes progress on a person whose repeating blockouts need more reads than one call allows", async () => {
    const people = createPeople({
      p1: { repeatingBlockouts: 90, coveringBlockout: 80 },
      p2: { repeatingBlockouts: 1 },
    });

    const { details, requests } = await loadAll(
      {
        personIds: ["p1", "p2"],
        planId: PLAN_ID,
        serviceTypeId: SERVICE_TYPE_ID,
        date: PLAN_DATE,
        scheduleHistory: false,
      },
      people
    );

    expect({
      blocked: Object.fromEntries(
        details.map(({ personId, isBlockedForDate }) => [
          personId,
          isBlockedForDate,
        ])
      ),
      everyCallUnderCap: requests.every(
        (sent) => sent <= PLANNING_CENTER_REQUEST_CAP
      ),
      calls: requests.length,
      datesReadOnce:
        new Set(
          people.getPersonBlockoutDatesPage.mock.calls.map(([, id]) => id)
        ).size === people.getPersonBlockoutDatesPage.mock.calls.length,
    }).toStrictEqual({
      blocked: { p1: true, p2: false },
      everyCallUnderCap: true,
      calls: 3,
      datesReadOnce: true,
    });
  });

  it("advances the first person even when the procedure already spent its budget", async () => {
    const people = createPeople({ p1: { repeatingBlockouts: 1 }, p2: {} });
    const accounting = new PlanningCenterRequestAccounting({
      requestBudget: PLANNING_CENTER_REQUEST_CAP,
    });
    for (let index = 0; index < PROGRESSIVE_REQUEST_BUDGET; index += 1) {
      accounting.recordRequest();
    }

    const { batch } = await runCall(
      {
        personIds: ["p1", "p2"],
        planId: PLAN_ID,
        serviceTypeId: SERVICE_TYPE_ID,
        date: PLAN_DATE,
        scheduleHistory: false,
      },
      people,
      accounting
    );

    expect({
      detailed: batch.people.map(({ personId }) => personId),
      deferred: batch.deferredPersonIds,
      progress: batch.continuation.people,
    }).toStrictEqual({
      detailed: [],
      deferred: ["p1", "p2"],
      // Only the blockout list fit: its one repeating blockout is left to read.
      progress: [
        {
          personId: "p1",
          blocked: false,
          blockoutsOffset: null,
          pendingBlockouts: [
            { blockoutId: "p1-blockout-0", timeZone: "UTC", datesOffset: 0 },
          ],
          rehearsalTimes: { plans: [], times: [] },
        },
      ],
    });
  });

  describe("with someone away for part of the day", () => {
    // Services at 9 AM and 6 PM Pacific on Sunday May 3, with a rehearsal at 4 PM.
    const morning = timeOf(
      "morning",
      "2026-05-03T16:00:00Z",
      "2026-05-03T17:30:00Z",
      "service"
    );
    const evening = timeOf(
      "evening",
      "2026-05-04T01:00:00Z",
      "2026-05-04T02:30:00Z",
      "service"
    );
    const rehearsal = timeOf(
      "rehearsal",
      "2026-05-03T23:00:00Z",
      "2026-05-04T00:30:00Z",
      "rehearsal"
    );
    /** 8 AM to noon Pacific. */
    const untilNoon = away("2026-05-03T15:00:00Z", "2026-05-03T19:00:00Z");

    it.each([
      ["a morning blockout and an evening plan", untilNoon, [evening], false],
      ["a morning blockout and a morning plan", untilNoon, [morning], true],
      [
        "a morning blockout and a plan at both ends of the day",
        untilNoon,
        [morning, evening],
        true,
      ],
      [
        "a blockout that ends as the service starts",
        away("2026-05-03T21:00:00Z", "2026-05-04T01:00:00Z"),
        [evening],
        false,
      ],
      [
        "a blockout during the rehearsal that day",
        away("2026-05-03T21:00:00Z", "2026-05-04T00:00:00Z"),
        [rehearsal, evening],
        true,
      ],
      ["a morning blockout and a plan without times", untilNoon, [], true],
    ])("judges %s", async (_, blockout, ownTimes, expected) => {
      const { batch } = await runCall(
        {
          personIds: ["p1"],
          planId: PLAN_ID,
          serviceTypeId: SERVICE_TYPE_ID,
          date: "2026-05-03T16:00:00.000Z",
          scheduleHistory: false,
        },
        createPeople({ p1: { oneTimeBlockout: blockout } }, ownTimes),
        undefined,
        "America/Los_Angeles"
      );

      expect(batch.people).toStrictEqual([
        { personId: "p1", isBlockedForDate: expected },
      ]);
    });

    it("goes by the whole day when an older iPhone build names no service type", async () => {
      const { batch } = await runCall(
        {
          personIds: ["p1"],
          planId: PLAN_ID,
          date: "2026-05-03T16:00:00.000Z",
          scheduleHistory: false,
        },
        createPeople({ p1: { oneTimeBlockout: untilNoon } }, [evening]),
        undefined,
        "America/Los_Angeles"
      );

      expect(batch.people).toStrictEqual([
        { personId: "p1", isBlockedForDate: true },
      ]);
    });
  });
});
