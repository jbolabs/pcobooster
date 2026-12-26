import type { PlanWindowHistoryBatch } from "@pcobooster/planning-center-models/candidate-list";
import type { WindowRosterPerson } from "@pcobooster/planning-center-models/plan-window-history";
import type { QueryClient } from "@tanstack/query-core";

/** How long a roster read for one plan's history serves the plans opened after it. */
export const WINDOW_ROSTER_REUSE_MS = 5 * 60 * 1000;

interface KnownRoster {
  readonly serviceTypeId: string;
  readonly people: readonly WindowRosterPerson[];
  readonly readAt: number;
}

/** One read of the weeks around a plan date. */
export interface WindowRead {
  /** Plans of a service type whose rosters the API can leave out. */
  readonly knownPlanIds: (serviceTypeId: string) => string[];
  /** The API's answer with the rosters it left out, as if it had read them all. */
  readonly complete: <Batch extends PlanWindowHistoryBatch>(
    serviceTypeId: string,
    batch: Batch
  ) => Batch;
}

export interface WindowRosters {
  readonly startRead: () => WindowRead;
  /** After a write: that plan's roster is read again, or every one when the plan isn't known. */
  readonly forget: (planId?: string) => void;
}

/** The people on each of a batch's plans, with their rows on that plan. */
const rostersByPlan = (
  people: readonly WindowRosterPerson[]
): Map<string, WindowRosterPerson[]> => {
  const byPlan = new Map<string, WindowRosterPerson[]>();
  for (const { personId, rows } of people) {
    for (const [planId, planRows] of Map.groupBy(rows, (row) => row.planId)) {
      if (planId !== null) {
        const roster = byPlan.get(planId) ?? [];
        roster.push({ personId, rows: planRows });
        byPlan.set(planId, roster);
      }
    }
  }
  return byPlan;
};

/** Everyone's rows in the order the batch lists its plans, as the API returns them. */
const mergePeople = (
  batch: PlanWindowHistoryBatch,
  reused: readonly WindowRosterPerson[]
): WindowRosterPerson[] => {
  const planOrder = new Map(batch.plans.map(({ id }, index) => [id, index]));
  const orderOf = (planId: string | null) =>
    planId === null ? planOrder.size : (planOrder.get(planId) ?? 0);
  return [
    ...Map.groupBy([...batch.people, ...reused], ({ personId }) => personId),
  ].map(([personId, parts]) => ({
    personId,
    rows: parts
      .flatMap(({ rows }) => rows)
      .toSorted((a, b) => orderOf(a.planId) - orderOf(b.planId)),
  }));
};

/**
 * Rosters already read for a nearby plan's history. The weeks around two Sundays are mostly the
 * same plans, and the API can only remember them on the server that read them, so opening the
 * next plan would otherwise read them all again.
 */
export const createWindowRosters = (): WindowRosters => {
  const known = new Map<string, KnownRoster>();
  const forgottenAt = new Map<string, number>();
  let allForgottenAt = 0;
  // Counts reads and writes in order, so a read that began before a write never outlives it.
  let step = 0;

  const startRead = (): WindowRead => {
    step += 1;
    const startedAt = step;
    const oldest = Date.now() - WINDOW_ROSTER_REUSE_MS;
    const reusable = new Map(
      [...known].filter(([, { readAt }]) => readAt > oldest)
    );
    return {
      knownPlanIds: (serviceTypeId) =>
        [...reusable].flatMap(([planId, roster]) =>
          roster.serviceTypeId === serviceTypeId ? [planId] : []
        ),
      complete: (serviceTypeId, batch) => {
        const readAt = Date.now();
        for (const [planId, people] of rostersByPlan(batch.people)) {
          reusable.delete(planId);
          if (
            startedAt > allForgottenAt &&
            startedAt > (forgottenAt.get(planId) ?? 0)
          ) {
            known.set(planId, { serviceTypeId, people, readAt });
          }
        }
        const reused = batch.plans.flatMap(
          ({ id }) => reusable.get(id)?.people ?? []
        );
        return reused.length === 0
          ? batch
          : { ...batch, people: mergePeople(batch, reused) };
      },
    };
  };

  return {
    startRead,
    forget: (planId) => {
      step += 1;
      if (planId === undefined) {
        known.clear();
        allForgottenAt = step;
        return;
      }
      known.delete(planId);
      forgottenAt.set(planId, step);
    },
  };
};

const byClient = new WeakMap<QueryClient, WindowRosters>();

/** The rosters this tab or app has read for plan-window histories. */
export const windowRostersOf = (queryClient: QueryClient): WindowRosters => {
  const existing = byClient.get(queryClient);
  if (existing !== undefined) {
    return existing;
  }
  const created = createWindowRosters();
  byClient.set(queryClient, created);
  return created;
};
