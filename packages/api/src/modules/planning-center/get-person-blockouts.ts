import {
  isRepeatingBlockout,
  repeatingBlockoutMayCover,
  toBlockout,
} from "@pcobooster/api/modules/planning-center/people/transforms";
import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import type { PlanningCenterPeopleService } from "@pcobooster/api/planning-center/services/people-service";
import type {
  Blockout,
  PCResource,
} from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";

const BLOCKOUT_DATES_CONCURRENCY = 4;

export interface FutureBlockoutsDependencies {
  readonly peopleService: Pick<
    PlanningCenterPeopleService,
    "getPersonBlockoutDates" | "getPersonBlockouts"
  >;
}

/**
 * A person's current and future blockouts. A repeating blockout itself holds only its first
 * occurrence, so its generated dates (up to a year ahead) are read instead: one request per
 * hundred dates, and none for one that stopped repeating.
 */
export const getFutureBlockoutsForPerson = (
  personId: string,
  { peopleService }: FutureBlockoutsDependencies
): Effect.Effect<Blockout[], PlanningCenterError> =>
  Effect.gen(function* readFutureBlockouts() {
    const now = new Date();
    const readBlockout = (
      parent: PCResource
    ): Effect.Effect<(Blockout | null)[], PlanningCenterError> => {
      if (!isRepeatingBlockout(parent)) {
        return Effect.succeed([toBlockout(parent, parent)]);
      }
      if (!repeatingBlockoutMayCover(parent, now)) {
        return Effect.succeed([]);
      }
      return Effect.map(
        peopleService.getPersonBlockoutDates(personId, parent.id),
        (dates) =>
          dates.map((date) => {
            const blockout = toBlockout(date, parent);
            return blockout === null
              ? null
              : {
                  ...blockout,
                  // Dates and blockouts are numbered separately.
                  id: `${parent.id}:${date.id}`,
                  repeatingBlockoutId: parent.id,
                };
          })
      );
    };
    const parents = yield* peopleService.getPersonBlockouts(personId);
    const blockouts = yield* Effect.forEach(parents, readBlockout, {
      concurrency: BLOCKOUT_DATES_CONCURRENCY,
    });
    return blockouts
      .flat()
      .flatMap((blockout) =>
        blockout === null || blockout.endsAt < now ? [] : [blockout]
      );
  });
