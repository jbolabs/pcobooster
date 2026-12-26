import { windowRostersOf } from "@pcobooster/client/window-rosters";
import type {
  PeopleDashboardPersonDetail,
  PlanWindowHistoryBatch,
  PositionCandidates,
} from "@pcobooster/contracts/http/people-schemas";
import type { PositionCandidate } from "@pcobooster/planning-center-models/position-candidates";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  cancelScheduleMutationQueries,
  invalidateCandidateHistoryQueries,
  isSavedPlanPersonId,
  optimisticallyMovePlanPerson,
  optimisticallySchedulePerson,
  optimisticallyUnschedulePlanPerson,
  optimisticallyUpdatePlanPersonStatus,
  createOptimisticPlanPersonId,
  reconcileOptimisticPlanPersonId,
  restoreScheduleCaches,
  SCHEDULE_MUTATION_RECONCILE_DELAY_MS,
  settleScheduleMutationQueries,
} from "@/hooks/use-schedule-cache-optimism";
import { readSavedMySchedule, writeSavedMySchedule } from "@/lib/agenda-cache";
import { savedTeamPositions } from "@/lib/plan-cache";
import {
  readCachedCandidateAvailability,
  readCachedPositionCandidates,
  writeCachedCandidateAvailability,
  writeCachedPositionCandidates,
} from "@/lib/position-candidates-cache";
import { queryKeys, scheduleMutationKey } from "@/lib/query-keys";

const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

const person = (
  overrides: Partial<PositionCandidate> = {}
): PositionCandidate => ({
  id: "person-1",
  firstName: "Andrew",
  lastName: "Hinea",
  fullName: "Andrew Hinea",
  photoUrl: null,
  photoThumbnailUrl: null,
  archived: false,
  selectedPlanRosterLabels: [],
  selectedPlanSlot: null,
  schedulingPreferences: null,
  ...overrides,
});

const candidates = (people: PositionCandidate[]): PositionCandidates => ({
  generatedAt: "2026-05-20T00:00:00.000Z",
  timeZone: "America/Los_Angeles",
  match: { planId: "plan-1", teamId: "team-1" },
  candidates: people,
});

const personDetail = (): PeopleDashboardPersonDetail => {
  const assignment = {
    positionName: "Sound",
    serviceTypeName: "Sunday",
    status: "U",
    planUrl: "/services/service-type-1/plans/plan-1/lineup",
    planPersonId: "plan-person-1",
  } as const;
  return {
    generatedAt: "2026-05-20T00:00:00.000Z",
    month: {
      year: 2026,
      monthIndex: 4,
      label: "May 2026",
      daysInMonth: 31,
      startsOnWeekday: 5,
    },
    previousMonth: "2026-04",
    nextMonth: "2026-06",
    requestBudget: {
      limit: 36,
      planningCenterRequests: 4,
      unresolvedRehearsalTimes: 0,
    },
    continuation: null,
    person: {
      id: "person-1",
      name: "Andrew Hinea",
      initials: "AH",
      photoThumbnailUrl: null,
      teams: ["Band"],
      roles: ["Sound"],
      servedPositions: [],
      tirednessDays: [],
      rhythm: {
        lastServedOn: null,
        nextServingOn: "2026-05-24",
        servedDays30: 0,
        servedDays90: 0,
        servedDays180: 0,
        upcomingDays30: 2,
        typicalGapDays: null,
        requests180: 2,
        declined180: 0,
        pendingUpcoming: 2,
        nextPendingOn: "2026-05-24",
        declinedAhead: [],
      },
      monthDays: [
        { ...assignment, day: 21, kind: "rehearsal" },
        { ...assignment, day: 24, kind: "service" },
        { ...assignment, day: 24, kind: "rehearsal" },
        {
          ...assignment,
          day: 31,
          kind: "service",
          planPersonId: "plan-person-2",
        },
      ],
    },
  };
};

const peopleKey = queryKeys.positionCandidates(
  "service-type-1",
  "team-1",
  "position-1",
  "plan-1"
);

const firstCandidate = (queryClient: QueryClient) =>
  queryClient.getQueryData<PositionCandidates>(peopleKey)?.candidates[0];

const windowRow = (id: string, planId: string) => ({
  id,
  planId,
  teamId: "team-1",
  teamPositionName: "Acoustic Guitar",
  status: "C",
  createdAt: "2026-05-01T00:00:00.000Z",
  timeIds: [],
  serviceTimeIds: [],
  declineReason: null,
});

const windowHistory = (): PlanWindowHistoryBatch[] => [
  {
    generatedAt: "2026-05-20T00:00:00.000Z",
    loadedPlanCount: 2,
    plans: [],
    planTimes: [],
    people: [
      {
        personId: "person-1",
        rows: [
          windowRow("plan-person-earlier", "plan-0"),
          windowRow("plan-person-1", "plan-1"),
        ],
      },
    ],
    deferredPlans: [],
    deferredRanges: [],
    requestBudget: {
      limit: 40,
      planningCenterRequests: 3,
      planRangeRequests: 1,
      rosterRequests: 2,
    },
  },
];

const decline = (personId: string, name: string) => ({
  planPersonId: `declined-${personId}`,
  personId,
  name,
  photoThumbnailUrl: null,
  reason: null,
});

const teamGroups = (): TeamPositionGroup[] => [
  {
    teamId: "team-1",
    teamName: "Band",
    positions: [
      {
        id: "position-1",
        name: "Acoustic Guitar",
        teamId: "team-1",
        teamName: "Band",
        neededCount: 1,
        filledPendingCount: 0,
        filledConfirmedCount: 0,
      },
    ],
  },
];

const installLocalStorageMock = () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      get length() {
        return storage.size;
      },
      getItem: (key: string) => storage.get(key) ?? null,
      key: (index: number) => [...storage.keys()][index] ?? null,
      removeItem: (key: string) => {
        storage.delete(key);
      },
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
    },
  });
};

describe(isSavedPlanPersonId, () => {
  it("rejects a stand-in until the assign returns Planning Center's ID", () => {
    const standIn = createOptimisticPlanPersonId(
      { planId: "plan-1", teamId: "team-1", positionId: "position-1" },
      "person-1"
    );
    expect(isSavedPlanPersonId(standIn)).toBeFalsy();
    expect(isSavedPlanPersonId("")).toBeFalsy();
    expect(isSavedPlanPersonId(null)).toBeFalsy();
    expect(isSavedPlanPersonId("123456")).toBeTruthy();
  });
});

/** Someone’s place on a plan, as window histories carry it. */
const drumsRow = (planId: string) => ({
  id: `plan-person-${planId}`,
  planId,
  teamId: "team-1",
  teamPositionName: "Drums",
  status: "C",
  createdAt: "2026-05-01T00:00:00Z",
  timeIds: [],
  serviceTimeIds: [],
  declineReason: null,
});

describe("schedule cache optimism", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("marks a scheduled person and slot immediately, then reconciles the real plan person id", () => {
    const queryClient = createQueryClient();
    const teamPositionsKey = queryKeys.teamPositions(
      "service-type-1",
      "plan-1",
      "series-1"
    );
    queryClient.setQueryData(peopleKey, candidates([person()]));
    queryClient.setQueryData<TeamPositionGroup[]>(
      teamPositionsKey,
      teamGroups()
    );

    optimisticallySchedulePerson(
      queryClient,
      {
        serviceTypeId: "service-type-1",
        planId: "plan-1",
        teamId: "team-1",
        positionId: "position-1",
      },
      { id: "person-1", fullName: "Andrew Hinea", photoThumbnailUrl: null },
      "optimistic-plan-person"
    );

    expect(firstCandidate(queryClient)?.selectedPlanSlot).toStrictEqual({
      planPersonId: "optimistic-plan-person",
      status: "pending",
      declineReason: null,
    });
    expect(
      queryClient.getQueryData<TeamPositionGroup[]>(teamPositionsKey)?.[0]
        ?.positions[0]
    ).toMatchObject({
      filledPendingCount: 1,
      filledConfirmedCount: 0,
      filledPeople: [
        {
          id: "person-1",
          planPersonId: "optimistic-plan-person",
          name: "Andrew Hinea",
          status: "pending",
        },
      ],
    });

    reconcileOptimisticPlanPersonId(
      queryClient,
      "optimistic-plan-person",
      "plan-person-1"
    );

    expect(firstCandidate(queryClient)?.selectedPlanSlot).toMatchObject({
      planPersonId: "plan-person-1",
    });
    expect(
      queryClient.getQueryData<TeamPositionGroup[]>(teamPositionsKey)?.[0]
        ?.positions[0]?.filledPeople?.[0]
    ).toMatchObject({ planPersonId: "plan-person-1" });
  });

  it("closes an open slot when someone is added and reopens it when that fails", () => {
    const queryClient = createQueryClient();
    const teamPositionsKey = queryKeys.teamPositions(
      "service-type-1",
      "plan-1",
      "series-1"
    );
    queryClient.setQueryData<TeamPositionGroup[]>(
      teamPositionsKey,
      teamGroups()
    );
    const openSlots = () =>
      queryClient.getQueryData<TeamPositionGroup[]>(teamPositionsKey)?.[0]
        ?.positions[0]?.neededCount;

    const snapshot = optimisticallySchedulePerson(
      queryClient,
      {
        serviceTypeId: "service-type-1",
        planId: "plan-1",
        teamId: "team-1",
        positionId: "position-1",
      },
      { id: "person-1", fullName: "Andrew Hinea", photoThumbnailUrl: null },
      "optimistic-plan-person"
    );
    expect(openSlots()).toBe(0);

    restoreScheduleCaches(queryClient, snapshot);
    expect(openSlots()).toBe(1);
  });

  it("puts someone on a position the plan doesn’t use yet", () => {
    const queryClient = createQueryClient();
    const key = queryKeys.teamPositions("service-type-1", "plan-1", "series-1");
    queryClient.setQueryData<TeamPositionGroup[]>(key, []);

    optimisticallySchedulePerson(
      queryClient,
      {
        serviceTypeId: "service-type-1",
        planId: "plan-1",
        teamId: "team-1",
        teamName: "Band",
        positionId: "position-9",
        positionName: "Percussion",
      },
      { id: "person-1", fullName: "Andrew Hinea", photoThumbnailUrl: null },
      "optimistic-plan-person"
    );

    expect(
      queryClient
        .getQueryData<TeamPositionGroup[]>(key)
        ?.map(({ teamName, positions }) => [
          teamName,
          positions.map(({ name, filledPeople }) => [
            name,
            filledPeople?.map(({ name: personName }) => personName),
          ]),
        ])
    ).toStrictEqual([["Band", [["Percussion", ["Andrew Hinea"]]]]]);
  });

  it("moves someone with their answer and times into an open spot, and back when undone", () => {
    const queryClient = createQueryClient();
    const key = queryKeys.teamPositions("service-type-1", "plan-1", null);
    const position = { teamId: "team-1", teamName: "Band" };
    queryClient.setQueryData<TeamPositionGroup[]>(key, [
      {
        ...position,
        positions: [
          {
            ...position,
            id: "vocals",
            name: "Vocals",
            neededCount: 0,
            filledPeople: [
              {
                id: "avery",
                personId: "avery",
                planPersonId: "pp-1",
                name: "Avery Lane",
                status: "confirmed",
                rawStatus: "C",
                assignedTimeIds: ["nine", "eleven"],
                notification: null,
              },
            ],
          },
          { ...position, id: "guitar", name: "Guitar", neededCount: 1 },
        ],
      },
    ]);
    const lineup = () =>
      queryClient
        .getQueryData<TeamPositionGroup[]>(key)?.[0]
        ?.positions.map(({ name, neededCount, filledPeople }) => ({
          name,
          open: neededCount,
          people: (filledPeople ?? []).map(
            ({ name: who, status, assignedTimeIds }) => [
              who,
              status,
              assignedTimeIds,
            ]
          ),
        }));
    const avery = ["Avery Lane", "confirmed", ["nine", "eleven"]];

    const snapshot = optimisticallyMovePlanPerson(queryClient, "pp-1", {
      serviceTypeId: "service-type-1",
      planId: "plan-1",
      teamId: "team-1",
      teamName: "Band",
      positionId: "guitar",
      positionName: "Guitar",
    });
    expect(lineup()).toStrictEqual([
      { name: "Vocals", open: 0, people: [] },
      { name: "Guitar", open: 0, people: [avery] },
    ]);

    restoreScheduleCaches(queryClient, snapshot);
    expect(lineup()).toStrictEqual([
      { name: "Vocals", open: 0, people: [avery] },
      { name: "Guitar", open: 1, people: [] },
    ]);
  });

  it("covers the oldest decline when someone is added and brings it back when that fails", () => {
    const queryClient = createQueryClient();
    const key = queryKeys.teamPositions("service-type-1", "plan-1", "series-1");
    queryClient.setQueryData<TeamPositionGroup[]>(
      key,
      teamGroups().map((group) => ({
        ...group,
        positions: group.positions.map((position) => ({
          ...position,
          declinedPeople: [
            decline("person-8", "Ana"),
            decline("person-9", "Cy"),
          ],
        })),
      }))
    );
    const declined = () =>
      queryClient
        .getQueryData<TeamPositionGroup[]>(key)?.[0]
        ?.positions[0]?.declinedPeople?.map(({ name }) => name);

    const snapshot = optimisticallySchedulePerson(
      queryClient,
      {
        serviceTypeId: "service-type-1",
        planId: "plan-1",
        teamId: "team-1",
        positionId: "position-1",
      },
      { id: "person-1", fullName: "Andrew Hinea", photoThumbnailUrl: null },
      "optimistic-plan-person"
    );
    expect(declined()).toStrictEqual(["Cy"]);

    restoreScheduleCaches(queryClient, snapshot);
    expect(declined()).toStrictEqual(["Ana", "Cy"]);
  });

  it("inserts a one-off scheduled person into the selected people cache immediately", () => {
    const queryClient = createQueryClient();
    const teamPositionsKey = queryKeys.teamPositions(
      "service-type-1",
      "plan-1",
      "series-1"
    );
    queryClient.setQueryData(peopleKey, candidates([person()]));
    queryClient.setQueryData<TeamPositionGroup[]>(
      teamPositionsKey,
      teamGroups()
    );

    optimisticallySchedulePerson(
      queryClient,
      {
        serviceTypeId: "service-type-1",
        planId: "plan-1",
        teamId: "team-1",
        positionId: "position-1",
      },
      {
        id: "person-2",
        firstName: "Samuel",
        lastName: "Stefan",
        fullName: "Samuel Stefan",
        photoThumbnailUrl: "https://example.com/samuel.jpg",
      },
      "optimistic-plan-person-2"
    );

    const cached =
      queryClient.getQueryData<PositionCandidates>(peopleKey)?.candidates;
    // Appended, so the detail batches before it keep their keys.
    expect(cached?.map(({ id }) => id)).toStrictEqual(["person-1", "person-2"]);
    expect(cached?.[1]).toMatchObject({
      id: "person-2",
      firstName: "Samuel",
      lastName: "Stefan",
      fullName: "Samuel Stefan",
      photoThumbnailUrl: "https://example.com/samuel.jpg",
      selectedPlanSlot: {
        planPersonId: "optimistic-plan-person-2",
        status: "pending",
      },
    });
    expect(
      queryClient.getQueryData<TeamPositionGroup[]>(teamPositionsKey)?.[0]
        ?.positions[0]?.filledPeople?.[0]
    ).toMatchObject({
      id: "person-2",
      planPersonId: "optimistic-plan-person-2",
      name: "Samuel Stefan",
      status: "pending",
    });
  });

  it("updates status, removes declined people from filled slot counts, and restores snapshots", () => {
    const queryClient = createQueryClient();
    const teamPositionsKey = queryKeys.teamPositions(
      "service-type-1",
      "plan-1",
      "series-1"
    );
    queryClient.setQueryData(
      peopleKey,
      candidates([
        person({
          selectedPlanSlot: {
            planPersonId: "plan-person-1",
            status: "pending",
            declineReason: null,
          },
        }),
      ])
    );
    queryClient.setQueryData<TeamPositionGroup[]>(teamPositionsKey, [
      {
        teamId: "team-1",
        teamName: "Band",
        positions: [
          {
            ...teamGroups()[0].positions[0],
            filledPendingCount: 1,
            filledConfirmedCount: 0,
            filledPeople: [
              {
                id: "person-1",
                planPersonId: "plan-person-1",
                name: "Andrew Hinea",
                status: "pending",
                rawStatus: "U",
                photoThumbnailUrl: null,
                notification: null,
              },
            ],
          },
        ],
      },
    ]);

    const snapshot = optimisticallyUpdatePlanPersonStatus(
      queryClient,
      "plan-person-1",
      "C"
    );

    expect({
      slot: firstCandidate(queryClient)?.selectedPlanSlot,
      position:
        queryClient.getQueryData<TeamPositionGroup[]>(teamPositionsKey)?.[0]
          ?.positions[0],
    }).toMatchObject({
      slot: { planPersonId: "plan-person-1", status: "confirmed" },
      position: { filledPendingCount: 0, filledConfirmedCount: 1 },
    });

    const declineSnapshot = optimisticallyUpdatePlanPersonStatus(
      queryClient,
      "plan-person-1",
      "D"
    );

    expect({
      slot: firstCandidate(queryClient)?.selectedPlanSlot,
      position:
        queryClient.getQueryData<TeamPositionGroup[]>(teamPositionsKey)?.[0]
          ?.positions[0],
    }).toMatchObject({
      slot: { planPersonId: "plan-person-1", status: "declined" },
      position: {
        filledPendingCount: 0,
        filledConfirmedCount: 0,
        filledPeople: undefined,
        declinedPeople: [
          { planPersonId: "plan-person-1", name: "Andrew Hinea" },
        ],
      },
    });

    restoreScheduleCaches(queryClient, declineSnapshot);
    restoreScheduleCaches(queryClient, snapshot);

    expect({
      slot: firstCandidate(queryClient)?.selectedPlanSlot,
      position:
        queryClient.getQueryData<TeamPositionGroup[]>(teamPositionsKey)?.[0]
          ?.positions[0],
    }).toMatchObject({
      slot: { planPersonId: "plan-person-1", status: "pending" },
      position: { filledPendingCount: 1, filledConfirmedCount: 0 },
    });
  });

  it("clears schedule state when a plan person is unscheduled", () => {
    const historyKey = queryKeys.planWindowHistory("2026-05-24T10:00:00.000Z");
    const queryClient = createQueryClient();
    const teamPositionsKey = queryKeys.teamPositions(
      "service-type-1",
      "plan-1",
      "series-1"
    );
    queryClient.setQueryData(
      peopleKey,
      candidates([
        person({
          selectedPlanSlot: {
            planPersonId: "plan-person-1",
            status: "confirmed",
            declineReason: null,
          },
        }),
      ])
    );
    queryClient.setQueryData(historyKey, windowHistory());
    queryClient.setQueryData<TeamPositionGroup[]>(teamPositionsKey, [
      {
        teamId: "team-1",
        teamName: "Band",
        positions: [
          {
            ...teamGroups()[0].positions[0],
            filledPendingCount: 0,
            filledConfirmedCount: 1,
            filledPeople: [
              {
                id: "person-1",
                planPersonId: "plan-person-1",
                name: "Andrew Hinea",
                status: "confirmed",
                rawStatus: "C",
                photoThumbnailUrl: null,
                notification: null,
              },
            ],
          },
        ],
      },
    ]);

    optimisticallyUnschedulePlanPerson(queryClient, "plan-person-1");

    expect({
      slot: firstCandidate(queryClient)?.selectedPlanSlot,
      windowRows: queryClient
        .getQueryData<PlanWindowHistoryBatch[]>(historyKey)?.[0]
        ?.people[0]?.rows.map(({ id }) => id),
    }).toStrictEqual({
      slot: null,
      // History's copy of the plan must not put the person back on the slot.
      windowRows: ["plan-person-earlier"],
    });
    expect(
      queryClient.getQueryData<TeamPositionGroup[]>(teamPositionsKey)?.[0]
        ?.positions[0]
    ).toMatchObject({
      filledPendingCount: 0,
      filledConfirmedCount: 0,
      filledPeople: undefined,
    });
  });

  it("changes, removes and restores an assignment on the person's own page", () => {
    const queryClient = createQueryClient();
    const detailKey = ["people-dashboard-person", "person-1", "2026-05"];
    queryClient.setQueryData(detailKey, personDetail());
    const statuses = () =>
      queryClient
        .getQueryData<PeopleDashboardPersonDetail>(detailKey)
        ?.person.monthDays.map(({ day, kind, status }) => [day, kind, status]);

    optimisticallyUpdatePlanPersonStatus(queryClient, "plan-person-1", "C");
    const confirmed = statuses();
    const declined = optimisticallyUpdatePlanPersonStatus(
      queryClient,
      "plan-person-1",
      "D"
    );
    const afterDecline = statuses();
    restoreScheduleCaches(queryClient, declined);

    expect({ confirmed, afterDecline, restored: statuses() }).toStrictEqual({
      confirmed: [
        [21, "rehearsal", "C"],
        [24, "service", "C"],
        [24, "rehearsal", "C"],
        [31, "service", "U"],
      ],
      afterDecline: [[31, "service", "U"]],
      restored: [
        [21, "rehearsal", "C"],
        [24, "service", "C"],
        [24, "rehearsal", "C"],
        [31, "service", "U"],
      ],
    });
  });

  it("restores a declined person to the sidebar when they accept again", () => {
    const queryClient = createQueryClient();
    const key = queryKeys.teamPositions("service-type-1", "plan-1", null);
    queryClient.setQueryData(
      peopleKey,
      candidates([
        person({
          selectedPlanSlot: {
            planPersonId: "pp-1",
            status: "declined",
            declineReason: "Away",
          },
        }),
      ])
    );
    queryClient.setQueryData(key, teamGroups());
    optimisticallyUpdatePlanPersonStatus(queryClient, "pp-1", "C");
    expect(
      queryClient.getQueryData<TeamPositionGroup[]>(key)?.[0]?.positions[0]
    ).toMatchObject({
      neededCount: 1,
      filledConfirmedCount: 1,
      filledPendingCount: 0,
      filledPeople: [
        { id: "person-1", planPersonId: "pp-1", status: "confirmed" },
      ],
    });
    expect(firstCandidate(queryClient)).toMatchObject({
      selectedPlanSlot: { planPersonId: "pp-1", status: "confirmed" },
      selectedPlanRosterLabels: ["Band - Acoustic Guitar"],
    });
  });

  it("removes only the selected assignment when the same person serves in other slots and plans", () => {
    const queryClient = createQueryClient();
    const otherSlotKey = queryKeys.positionCandidates(
      "service-type-1",
      "team-1",
      "position-2",
      "plan-1"
    );
    const otherPlanKey = queryKeys.positionCandidates(
      "service-type-1",
      "team-1",
      "position-1",
      "plan-2"
    );
    for (const [key, id] of [
      [peopleKey, "pp-remove"],
      [otherSlotKey, "pp-other-slot"],
      [otherPlanKey, "pp-other-plan"],
    ] as const) {
      queryClient.setQueryData(
        key,
        candidates([
          person({
            selectedPlanSlot: {
              planPersonId: id,
              status: "confirmed",
              declineReason: null,
            },
          }),
        ])
      );
    }
    optimisticallyUnschedulePlanPerson(queryClient, "pp-remove");
    expect(
      [peopleKey, otherSlotKey, otherPlanKey].map(
        (key) =>
          queryClient.getQueryData<PositionCandidates>(key)?.candidates[0]
            ?.selectedPlanSlot
      )
    ).toStrictEqual([
      null,
      {
        planPersonId: "pp-other-slot",
        status: "confirmed",
        declineReason: null,
      },
      {
        planPersonId: "pp-other-plan",
        status: "confirmed",
        declineReason: null,
      },
    ]);
  });

  it("keeps other position labels in step with the sidebar after add, decline, accept and remove", () => {
    const queryClient = createQueryClient();
    const key = queryKeys.teamPositions("service-type-1", "plan-1", null);
    const otherKey = queryKeys.positionCandidates(
      "service-type-1",
      "team-1",
      "position-2",
      "plan-1"
    );
    queryClient.setQueryData(key, teamGroups());
    queryClient.setQueryData(peopleKey, candidates([person()]));
    queryClient.setQueryData(otherKey, candidates([person()]));
    const untouchedKey = queryKeys.positionCandidates(
      "service-type-1",
      "team-1",
      "position-1",
      "plan-2"
    );
    queryClient.setQueryData(
      queryKeys.teamPositions("service-type-1", "plan-2", null),
      teamGroups()
    );
    queryClient.setQueryData(
      untouchedKey,
      candidates([person({ selectedPlanRosterLabels: ["Vocals - Alto"] })])
    );
    optimisticallySchedulePerson(
      queryClient,
      {
        serviceTypeId: "service-type-1",
        planId: "plan-1",
        teamId: "team-1",
        positionId: "position-1",
      },
      person(),
      "pp-1"
    );
    const otherLabels = () =>
      queryClient.getQueryData<PositionCandidates>(otherKey)?.candidates[0]
        ?.selectedPlanRosterLabels;
    expect(otherLabels()).toStrictEqual(["Band - Acoustic Guitar"]);
    expect(
      queryClient.getQueryData<PositionCandidates>(untouchedKey)?.candidates[0]
        ?.selectedPlanRosterLabels
    ).toStrictEqual(["Vocals - Alto"]);
    optimisticallyUpdatePlanPersonStatus(queryClient, "pp-1", "D");
    expect({
      labels: otherLabels(),
      filled:
        queryClient.getQueryData<TeamPositionGroup[]>(key)?.[0]?.positions[0]
          ?.filledConfirmedCount,
    }).toStrictEqual({ labels: [], filled: 0 });
    optimisticallyUpdatePlanPersonStatus(queryClient, "pp-1", "U");
    expect({
      labels: otherLabels(),
      filled:
        queryClient.getQueryData<TeamPositionGroup[]>(key)?.[0]?.positions[0]
          ?.filledPendingCount,
    }).toStrictEqual({ labels: ["Band - Acoustic Guitar"], filled: 1 });
    optimisticallyUnschedulePlanPerson(queryClient, "pp-1");
    expect({
      slot: firstCandidate(queryClient)?.selectedPlanSlot,
      filled:
        queryClient.getQueryData<TeamPositionGroup[]>(key)?.[0]?.positions[0]
          ?.filledPendingCount,
    }).toStrictEqual({ slot: null, filled: 0 });
  });

  it("rolls back one failed add without erasing a later add or open-slot edit", () => {
    const queryClient = createQueryClient();
    const key = queryKeys.teamPositions("service-type-1", "plan-1", null);
    queryClient.setQueryData(key, teamGroups());
    queryClient.setQueryData(
      peopleKey,
      candidates([
        person(),
        person({ id: "person-2", fullName: "Beth Person" }),
      ])
    );
    const slot = {
      serviceTypeId: "service-type-1",
      planId: "plan-1",
      teamId: "team-1",
      positionId: "position-1",
    };
    const failed = optimisticallySchedulePerson(
      queryClient,
      slot,
      person(),
      "pp-failed"
    );
    optimisticallySchedulePerson(
      queryClient,
      slot,
      person({ id: "person-2", fullName: "Beth Person" }),
      "pp-saved"
    );
    queryClient.setQueryData<TeamPositionGroup[]>(key, (groups) =>
      groups?.map((group) => ({
        ...group,
        positions: group.positions.map((position) => ({
          ...position,
          neededCount: 3,
        })),
      }))
    );
    restoreScheduleCaches(queryClient, failed);
    expect(
      queryClient
        .getQueryData<PositionCandidates>(peopleKey)
        ?.candidates.map((candidate) => ({
          id: candidate.id,
          slot: candidate.selectedPlanSlot,
        }))
    ).toStrictEqual([
      { id: "person-1", slot: null },
      {
        id: "person-2",
        slot: {
          planPersonId: "pp-saved",
          status: "pending",
          declineReason: null,
        },
      },
    ]);
    expect(
      queryClient.getQueryData<TeamPositionGroup[]>(key)?.[0]?.positions[0]
    ).toMatchObject({
      neededCount: 3,
      filledPendingCount: 1,
      filledConfirmedCount: 0,
      filledPeople: [
        { id: "person-2", planPersonId: "pp-saved", status: "pending" },
      ],
    });
  });

  it("cancels current-user plan membership and affected schedule query families", async () => {
    const queryClient = createQueryClient();
    const cancelQueries = vi
      .spyOn(queryClient, "cancelQueries")
      .mockResolvedValue();

    await cancelScheduleMutationQueries(queryClient, {
      serviceTypeId: "service-type-1",
      planId: "plan-1",
      teamId: "team-1",
      positionId: "position-1",
    });

    expect(
      cancelQueries.mock.calls.map(([filters]) => ({
        queryKey: filters?.queryKey,
        filtered: filters?.predicate !== undefined,
      }))
    ).toStrictEqual([
      { queryKey: ["my-scheduled-plans"], filtered: false },
      {
        queryKey: ["team-positions", "service-type-1", "plan-1"],
        filtered: false,
      },
      { queryKey: ["people", "service-type-1"], filtered: true },
      { queryKey: ["people-plan-window-history"], filtered: false },
      // Only details that carry schedule history; blockouts are untouched.
      { queryKey: ["people-candidate-details"], filtered: true },
    ]);
  });

  it("reads a changed plan’s roster again, and every one when the plan isn’t known", () => {
    const queryClient = createQueryClient();
    const rosters = windowRostersOf(queryClient);
    rosters.startRead().complete("service-type-1", {
      plans: [],
      planTimes: [],
      people: [
        {
          personId: "person-1",
          rows: [drumsRow("plan-1"), drumsRow("plan-2")],
        },
      ],
      loadedPlanCount: 2,
      deferredPlans: [],
      deferredRanges: [],
    });
    const known = () => rosters.startRead().knownPlanIds("service-type-1");

    const before = known();
    settleScheduleMutationQueries(queryClient, {
      serviceTypeId: "service-type-1",
      planId: "plan-1",
    });
    const afterOnePlan = known();
    settleScheduleMutationQueries(queryClient, { personId: "person-1" });

    expect({ before, afterOnePlan, afterUnknown: known() }).toStrictEqual({
      before: ["plan-1", "plan-2"],
      afterOnePlan: ["plan-2"],
      afterUnknown: [],
    });
  });

  it("settles optimistic mutations without immediately refetching the active view", () => {
    vi.useFakeTimers();
    const queryClient = createQueryClient();
    const invalidateQueries = vi
      .spyOn(queryClient, "invalidateQueries")
      .mockResolvedValue();
    const refetchQueries = vi
      .spyOn(queryClient, "refetchQueries")
      .mockResolvedValue();

    settleScheduleMutationQueries(queryClient, {
      serviceTypeId: "service-type-1",
      planId: "plan-1",
      teamId: "team-1",
      positionId: "position-1",
    });
    settleScheduleMutationQueries(queryClient, {
      serviceTypeId: "service-type-1",
      planId: "plan-1",
      teamId: "team-1",
      positionId: "position-1",
    });

    expect(
      invalidateQueries.mock.calls
        .slice(0, 5)
        .map(([filters]) => [filters?.queryKey, filters?.refetchType])
    ).toStrictEqual([
      [["my-scheduled-plans"], "inactive"],
      [["team-positions", "service-type-1", "plan-1"], "inactive"],
      [["people", "service-type-1"], "inactive"],
      // Window histories cost up to 40 requests; only the one on screen refetches.
      [["people-plan-window-history"], "none"],
      [["people-candidate-details"], "none"],
    ]);
    expect(refetchQueries).not.toHaveBeenCalled();

    vi.advanceTimersByTime(SCHEDULE_MUTATION_RECONCILE_DELAY_MS);

    expect(
      refetchQueries.mock.calls.map(([filters]) => [
        filters?.queryKey,
        filters?.type,
      ])
    ).toStrictEqual([
      [["my-scheduled-plans"], "active"],
      [["team-positions", "service-type-1", "plan-1"], "active"],
      [["people", "service-type-1"], "active"],
      [["people-plan-window-history"], "active"],
      [["people-candidate-details"], "active"],
    ]);
  });

  it("waits for an outstanding write before reconciling the active sidebar and candidates", async () => {
    vi.useFakeTimers();
    const queryClient = createQueryClient();
    const started = Promise.withResolvers<null>();
    const response = Promise.withResolvers<null>();
    const operation = queryClient
      .getMutationCache()
      .build(queryClient, {
        mutationKey: scheduleMutationKey,
        mutationFn: async (_input: null) => {
          started.resolve(null);
          await response.promise;
        },
      })
      .execute(null);
    await started.promise;
    queryClient.setQueryData(peopleKey, candidates([person()]));
    optimisticallySchedulePerson(
      queryClient,
      {
        serviceTypeId: "service-type-1",
        planId: "plan-1",
        teamId: "team-1",
        positionId: "position-1",
      },
      person(),
      "pp-pending"
    );
    const refetch = vi.spyOn(queryClient, "refetchQueries").mockResolvedValue();
    settleScheduleMutationQueries(queryClient, {
      serviceTypeId: "service-type-1",
      planId: "plan-1",
    });
    refetch.mockClear();
    vi.advanceTimersByTime(SCHEDULE_MUTATION_RECONCILE_DELAY_MS);
    expect({
      refetches: refetch.mock.calls.length,
      slot: firstCandidate(queryClient)?.selectedPlanSlot,
    }).toStrictEqual({
      refetches: 0,
      slot: {
        planPersonId: "pp-pending",
        status: "pending",
        declineReason: null,
      },
    });
    response.resolve(null);
    await operation;
    vi.advanceTimersByTime(SCHEDULE_MUTATION_RECONCILE_DELAY_MS);
    expect(
      refetch.mock.calls.map(([filters]) => filters?.queryKey)
    ).toStrictEqual([
      ["my-scheduled-plans"],
      ["team-positions", "service-type-1", "plan-1"],
      ["people", "service-type-1"],
      ["people-plan-window-history"],
      ["people-candidate-details"],
    ]);
  });

  it("clears persisted schedule snapshots when schedule mutations settle", () => {
    installLocalStorageMock();
    const queryClient = createQueryClient();
    const dateKey = "2026-05-24T10:00:00.000Z";
    writeSavedMySchedule([{ entries: [], nextOffset: null }]);
    writeCachedPositionCandidates(
      "service-type-1",
      "team-1",
      "position-1",
      "plan-1",
      candidates([person()])
    );
    writeCachedCandidateAvailability({ planId: "plan-1", dateKey }, [
      { personId: "person-1", isBlockedForDate: true },
    ]);
    savedTeamPositions.write("service-type-1", "plan-1", teamGroups());

    settleScheduleMutationQueries(queryClient, {
      serviceTypeId: "service-type-1",
      planId: "plan-1",
      teamId: "team-1",
      positionId: "position-1",
    });

    expect(readSavedMySchedule()).toBeUndefined();
    expect(
      readCachedPositionCandidates(
        "service-type-1",
        "team-1",
        "position-1",
        "plan-1"
      )
    ).toBeUndefined();
    // Blockouts do not change when someone is scheduled.
    expect(
      readCachedCandidateAvailability({ planId: "plan-1", dateKey }, [
        "person-1",
      ])?.data
    ).toStrictEqual([{ personId: "person-1", isBlockedForDate: true }]);
    expect(savedTeamPositions.read("service-type-1", "plan-1")).toBeUndefined();
  });

  it("marks candidate history stale and blockouts stale after plan time writes", async () => {
    installLocalStorageMock();
    const queryClient = createQueryClient();
    const dateKey = "2026-05-24T10:00:00.000Z";
    const windowKey = queryKeys.planWindowHistory(dateKey);
    const historyDetailsKey = queryKeys.candidateDetails(
      dateKey,
      "plan-1",
      true,
      ["person-1"]
    );
    const blockoutDetailsKey = queryKeys.candidateDetails(
      dateKey,
      "plan-1",
      false,
      ["person-1"]
    );
    const slotKey = queryKeys.positionCandidates(
      "service-type-1",
      "team-1",
      "position-1",
      "plan-1"
    );
    for (const key of [windowKey, historyDetailsKey, blockoutDetailsKey]) {
      queryClient.setQueryData(key, []);
    }
    queryClient.setQueryData(slotKey, candidates([person()]));
    writeCachedPositionCandidates(
      "service-type-1",
      "team-1",
      "position-1",
      "plan-1",
      candidates([person()])
    );
    writeCachedCandidateAvailability({ planId: "plan-1", dateKey }, [
      { personId: "person-1", isBlockedForDate: false },
    ]);

    await invalidateCandidateHistoryQueries(queryClient);

    const invalidated = (key: readonly unknown[]) =>
      queryClient.getQueryState(key)?.isInvalidated;
    expect({
      window: invalidated(windowKey),
      historyDetails: invalidated(historyDetailsKey),
      blockoutDetails: invalidated(blockoutDetailsKey),
      savedCandidates: readCachedPositionCandidates(
        "service-type-1",
        "team-1",
        "position-1",
        "plan-1"
      ),
      savedAvailability: readCachedCandidateAvailability(
        { planId: "plan-1", dateKey },
        ["person-1"]
      )?.data,
    }).toStrictEqual({
      window: true,
      historyDetails: true,
      blockoutDetails: true,
      savedCandidates: undefined,
      savedAvailability: undefined,
    });
  });
});
