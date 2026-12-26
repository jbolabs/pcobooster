import { windowRostersOf } from "@pcobooster/client/window-rosters";
import type {
  InvalidateQueryFilters,
  QueryClient,
} from "@tanstack/react-query";

import type { HeldWrite } from "../plan/held-write";
import type { PlanIds, PlanReadContext } from "../plan/reads";
import { peopleKeys } from "./reads";
import type { MonthDay, PersonDetail } from "./types";

/** One assignment on a person's page: a service and its rehearsals share it. */
export interface Commitment {
  readonly plan: PlanIds;
  readonly personId: string;
  readonly planPersonId: string;
}
/** Planning Center's codes, or off the plan. */
export type CommitmentChange = "C" | "U" | "D" | "remove";
type Shown = ReadonlyMap<string, CommitmentChange>;

/** The month as it will be: a person's page lists only what they are still on. */
export const withAnswers = (
  monthDays: readonly MonthDay[],
  answers: Shown
): MonthDay[] =>
  monthDays.flatMap((entry) => {
    const answer =
      entry.planPersonId === undefined
        ? undefined
        : answers.get(entry.planPersonId);
    if (answer === undefined) {
      return [entry];
    }
    return answer === "C" || answer === "U"
      ? [{ ...entry, status: answer }]
      : [];
  });

interface Pending {
  readonly planPersonId: string;
  readonly change: CommitmentChange;
}

/**
 * Answers changed from people's own pages. A change shows over whatever the reads hold until it
 * is saved or taken back, so a refetch in between can't undo it on screen.
 */
export class CommitmentAnswers {
  private readonly cache: QueryClient;
  private pending: readonly Pending[] = [];
  private shown: Shown = new Map();
  private readonly listeners = new Set<() => void>();
  /** One write at a time per assignment, in the order they were made. */
  private readonly tails = new Map<string, Promise<void>>();
  constructor(cache: QueryClient) {
    this.cache = cache;
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  readonly snapshot = (): Shown => this.shown;

  private show(pending: readonly Pending[]): void {
    this.pending = pending;
    this.shown = new Map(
      pending.map(({ planPersonId, change }) => [planPersonId, change])
    );
    for (const listener of this.listeners) {
      listener();
    }
  }

  /** Shows the change now and saves it, once `held` lets it go if it can be undone. */
  async change(
    read: PlanReadContext,
    commitment: Commitment,
    change: CommitmentChange,
    held?: HeldWrite
  ): Promise<void> {
    const { planPersonId } = commitment;
    const entry: Pending = { planPersonId, change };
    this.show([...this.pending, entry]);
    const before = this.tails.get(planPersonId);
    const run = async () => {
      try {
        await before;
      } catch {
        // Whoever made that change was told.
      }
      if (held !== undefined && !(await held.released)) {
        return;
      }
      await this.save(read, commitment, change);
    };
    const saving = run();
    this.tails.set(planPersonId, saving);
    try {
      await saving;
    } finally {
      this.show(this.pending.filter((other) => other !== entry));
    }
  }

  private async save(
    { client, scope }: PlanReadContext,
    { plan, personId, planPersonId }: Commitment,
    change: CommitmentChange
  ): Promise<void> {
    const input = {
      serviceTypeId: plan.serviceTypeId,
      planId: plan.planId,
      personId,
      planPersonId,
    };
    await client.run((api) =>
      change === "remove"
        ? api.schedule.remove({ params: input, query: input })
        : api.schedule.updateStatus({
            params: input,
            payload: { ...input, status: change },
          })
    );
    windowRostersOf(this.cache).forget(plan.planId);
    const months = { queryKey: peopleKeys.personFamily(scope, personId) };
    await this.cache.cancelQueries(months);
    const saved = new Map([[planPersonId, change]]);
    this.cache.setQueriesData<PersonDetail>(months, (detail) =>
      detail === undefined
        ? detail
        : {
            ...detail,
            person: {
              ...detail.person,
              monthDays: withAnswers(detail.person.monthDays, saved),
            },
          }
    );
    const changed: InvalidateQueryFilters[] = [
      months,
      {
        // Only the batch that holds them: each one reads several people's schedules.
        queryKey: peopleKeys.activityFamily(scope),
        predicate: ({ queryKey }) =>
          Array.isArray(queryKey[2]) && queryKey[2].includes(personId),
      },
      {
        queryKey: [
          scope,
          "catalog.teamPositions",
          plan.serviceTypeId,
          plan.planId,
        ],
      },
      { queryKey: [scope, "people.positionCandidates", plan.serviceTypeId] },
      { queryKey: [scope, "people.planWindowHistory"] },
      { queryKey: [scope, "people.myScheduledPlans"] },
    ];
    for (const filters of changed) {
      void this.cache.invalidateQueries(filters);
    }
  }
}

const stores = new WeakMap<QueryClient, CommitmentAnswers>();

export const commitmentAnswers = (cache: QueryClient): CommitmentAnswers => {
  const existing = stores.get(cache);
  if (existing !== undefined) {
    return existing;
  }
  const created = new CommitmentAnswers(cache);
  stores.set(cache, created);
  return created;
};
