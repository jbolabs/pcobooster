import { moduleLog } from "@pcobooster/api/logging";
import {
  isRepeatingBlockout,
  repeatingBlockoutMayCover,
  toBlockout,
} from "@pcobooster/api/modules/planning-center/people/transforms";
import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import { readPagesWithinBudget } from "@pcobooster/api/planning-center/page-budget";
import type { PageRead } from "@pcobooster/api/planning-center/page-budget";
import { PlanningCenterPaginationError } from "@pcobooster/api/planning-center/pagination-error";
import {
  planningCenterRequestsSpent,
  withPlanningCenterRequestCount,
} from "@pcobooster/api/planning-center/request-budget";
import type { PlanningCenterPeopleService } from "@pcobooster/api/planning-center/services/people-service";
import type { PeopleBlockedTimesInput } from "@pcobooster/contracts/http/people";
import type { BlockedTimesBatch } from "@pcobooster/contracts/http/people-schemas";
import type { BlockedTime } from "@pcobooster/planning-center-models/blocked-times";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";

const log = moduleLog("planning-center/blocked-times");

/** A Worker keeps at most 6 connections waiting for response headers. */
const READ_CONCURRENCY = 6;
/** Starting another person leaves room for the repeating blockouts of those already started. */
const START_RESERVE = 6;

export interface BlockedTimesDependencies {
  readonly people: Pick<
    PlanningCenterPeopleService,
    "getPersonBlockoutDatesPage" | "getPersonBlockoutsPage"
  >;
}

/** One person's reads during a call. */
interface PersonState {
  readonly personId: string;
  started: boolean;
  /** The next page of the blockout list, or `null` once it is all read. */
  listOffset: number | null;
  /** Repeating blockouts whose dates are still being read, with the next page of each. */
  readonly repeating: Map<
    string,
    { readonly parent: PCResource; readonly offset: number }
  >;
  readonly blocked: BlockedTime[];
}

const done = ({ listOffset, repeating }: PersonState): boolean =>
  listOffset === null && repeating.size === 0;

/**
 * When each person is blocked out between two instants, to the minute, without their reasons.
 * One read covers every plan in the window, so a grid of weeks costs what one plan does: a
 * request per page of a person's blockout list, and per page of dates of each repeating
 * blockout still running when the window starts.
 *
 * People who don't fit `PROGRESSIVE_REQUEST_BUDGET` come back in `deferredPersonIds`, never as
 * free. A follow-up call starts them again; the pages they already read are cached. A call that
 * finishes nobody fails typed, so clients never repeat one forever.
 */
export const getBlockedTimes = (
  { personIds, from, to }: PeopleBlockedTimesInput,
  { people }: BlockedTimesDependencies
): Effect.Effect<BlockedTimesBatch, PlanningCenterError> =>
  Effect.gen(function* readBlockedTimes() {
    const windowStart = new Date(from);
    const windowEnd = new Date(to);
    const states = [...new Set(personIds)].map((personId): PersonState => ({
      personId,
      started: false,
      listOffset: 0,
      repeating: new Map(),
      blocked: [],
    }));
    let pagesRead = 0;

    const keep = (state: PersonState, date: PCResource, parent: PCResource) => {
      const blockout = toBlockout(date, parent);
      if (
        blockout !== null &&
        blockout.startsAt <= windowEnd &&
        blockout.endsAt >= windowStart
      ) {
        const { startsAt, endsAt, timeZone = null } = blockout;
        state.blocked.push({ startsAt, endsAt, timeZone });
      }
    };

    const readList = (state: PersonState, offset: number) =>
      Effect.map(
        Effect.suspend(() =>
          people.getPersonBlockoutsPage(state.personId, offset)
        ),
        (page) => {
          pagesRead += 1;
          state.started = true;
          state.listOffset = page.nextOffset;
          for (const parent of page.data) {
            if (!isRepeatingBlockout(parent)) {
              keep(state, parent, parent);
            } else if (repeatingBlockoutMayCover(parent, windowStart)) {
              state.repeating.set(parent.id, { parent, offset: 0 });
            }
          }
        }
      );

    const readDates = (
      state: PersonState,
      parent: PCResource,
      offset: number
    ) =>
      Effect.map(
        Effect.suspend(() =>
          people.getPersonBlockoutDatesPage(state.personId, parent.id, offset)
        ),
        (page) => {
          pagesRead += 1;
          for (const date of page.data) {
            keep(state, date, parent);
          }
          if (page.nextOffset === null) {
            state.repeating.delete(parent.id);
          } else {
            state.repeating.set(parent.id, { parent, offset: page.nextOffset });
          }
        }
      );

    const nextReads = (): PageRead[] =>
      states.flatMap((state) => {
        const starts = !state.started;
        return [
          ...(state.listOffset === null
            ? []
            : [{ pages: 1, starts, run: readList(state, state.listOffset) }]),
          ...[...state.repeating.values()].map(({ parent, offset }) => ({
            pages: 1,
            starts,
            run: readDates(state, parent, offset),
          })),
        ];
      });

    yield* readPagesWithinBudget(nextReads, {
      concurrency: READ_CONCURRENCY,
      startReserve: START_RESERVE,
    });

    const finished = states.filter(done);
    const [first] = states;
    if (finished.length === 0 && first !== undefined) {
      return yield* Effect.fail(
        new PlanningCenterPaginationError({
          reason: "page-limit",
          path: `/services/v2/people/${first.personId}/blockouts`,
          pages: pagesRead,
        })
      );
    }
    yield* log.info("Blocked times read", {
      planningCenterRequests: yield* planningCenterRequestsSpent,
      pagesRead,
      requestedPeopleCount: states.length,
      finishedPeopleCount: finished.length,
    });
    return {
      people: finished.map(({ personId, blocked }) => ({ personId, blocked })),
      deferredPersonIds: states.flatMap((state) =>
        done(state) ? [] : [state.personId]
      ),
    };
  }).pipe(withPlanningCenterRequestCount);
