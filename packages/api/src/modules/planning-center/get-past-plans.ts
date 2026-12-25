import { moduleLog } from "@pcobooster/api/logging";
import { toPastPlans } from "@pcobooster/api/modules/planning-center/get-my-schedule";
import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import { readPagesWithinBudget } from "@pcobooster/api/planning-center/page-budget";
import type { PageRead } from "@pcobooster/api/planning-center/page-budget";
import { PlanningCenterPaginationError } from "@pcobooster/api/planning-center/pagination-error";
import {
  planningCenterRequestsSpent,
  withPlanningCenterRequestCount,
} from "@pcobooster/api/planning-center/request-budget";
import type { PlanningCenterPeopleService } from "@pcobooster/api/planning-center/services/people-service";
import type {
  PastPlan,
  PastPlansBatch,
} from "@pcobooster/contracts/http/people-schemas";
import { Effect } from "effect";

const log = moduleLog("planning-center/past-plans");

/** A Worker keeps at most 6 connections waiting for response headers. */
const READ_CONCURRENCY = 6;
/** Someone who serves more than a hundred times a year takes a second page. */
const START_RESERVE = 6;

export interface PastPlansDependencies {
  readonly people: Pick<PlanningCenterPeopleService, "getPersonPlansPage">;
}

interface PersonState {
  readonly personId: string;
  /** The next page of the person's plans, or `null` once they are all read. */
  offset: number | null;
  readonly entries: PastPlan[];
}

/**
 * The plans each person was or is on since `after`, at one request per page of a person's
 * schedules. People who don't fit `PROGRESSIVE_REQUEST_BUDGET` come back in
 * `deferredPersonIds`, never with a part of their plans. A follow-up call starts them again;
 * the pages they already read are cached. A call that finishes nobody fails typed, so clients
 * never repeat one forever.
 */
export const getPastPlans = (
  personIds: readonly string[],
  after: string,
  { people }: PastPlansDependencies
): Effect.Effect<PastPlansBatch, PlanningCenterError> =>
  Effect.gen(function* readPastPlans() {
    const states = [...new Set(personIds)].map((personId): PersonState => ({
      personId,
      offset: 0,
      entries: [],
    }));
    let pagesRead = 0;

    const readPage = (state: PersonState, offset: number) =>
      Effect.map(
        Effect.suspend(() =>
          people.getPersonPlansPage(state.personId, after, offset)
        ),
        (page) => {
          pagesRead += 1;
          state.offset = page.nextOffset;
          state.entries.push(...toPastPlans(page.data));
        }
      );

    const nextReads = (): PageRead[] =>
      states.flatMap((state) =>
        state.offset === null
          ? []
          : [
              {
                pages: 1,
                starts: state.offset === 0,
                run: readPage(state, state.offset),
              },
            ]
      );

    yield* readPagesWithinBudget(nextReads, {
      concurrency: READ_CONCURRENCY,
      startReserve: START_RESERVE,
    });

    const finished = states.filter(({ offset }) => offset === null);
    const [first] = states;
    if (finished.length === 0 && first !== undefined) {
      return yield* Effect.fail(
        new PlanningCenterPaginationError({
          reason: "page-limit",
          path: `/services/v2/people/${first.personId}/schedules`,
          pages: pagesRead,
        })
      );
    }
    yield* log.info("Past plans read", {
      planningCenterRequests: yield* planningCenterRequestsSpent,
      pagesRead,
      requestedPeopleCount: states.length,
      finishedPeopleCount: finished.length,
    });
    return {
      people: finished.map(({ personId, entries }) => ({ personId, entries })),
      deferredPersonIds: states.flatMap(({ personId, offset }) =>
        offset === null ? [] : [personId]
      ),
    };
  }).pipe(withPlanningCenterRequestCount);
