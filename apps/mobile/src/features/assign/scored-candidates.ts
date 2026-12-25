import { PEOPLE_CANDIDATE_DETAILS_BATCH_SIZE } from "@pcobooster/contracts/people";
import {
  assembleCandidateList,
  chunkPersonIds,
  collectCandidateDetails,
  expandWindowHistory,
  needsScheduleHistory,
} from "@pcobooster/planning-center-models/candidate-list";
import type { PersonWithAvailability } from "@pcobooster/planning-center-models/types";
import type { QueryClient } from "@tanstack/react-query";

import type { PlanReadContext } from "../plan/reads";
import { assignReads } from "./reads";
import type { CandidateSlot } from "./reads";

const readWindows = async (
  context: PlanReadContext,
  cache: QueryClient,
  dates: readonly string[]
) => {
  const windows = await Promise.all(
    dates.map(
      async (date) => await cache.query(assignReads.history(context, date))
    )
  );
  return windows.flat();
};

/**
 * Scored candidates for several slots on one plan, in the order given. People on more than one
 * roster are detailed once, so filling a whole plan costs little more than its rosters.
 */
export const loadScoredCandidates = async (
  context: PlanReadContext,
  cache: QueryClient,
  slots: readonly CandidateSlot[],
  /** The plan dates whose surrounding weeks supply the history; the slots' own by default. */
  historyDates?: readonly string[]
): Promise<PersonWithAvailability[][]> => {
  const [first] = slots;
  if (first === undefined) {
    return [];
  }
  const [history, ...rosters] = await Promise.all([
    readWindows(context, cache, historyDates ?? [first.date]),
    ...slots.map(
      async (slot) => await cache.query(assignReads.candidates(context, slot))
    ),
  ]);
  const scheduleHistory = needsScheduleHistory(history);
  const personIds = [
    ...new Set(
      rosters.flatMap(({ candidates }) => candidates.map(({ id }) => id))
    ),
  ];
  // Batches take turns in their query function, two at a time.
  const batches = await Promise.all(
    chunkPersonIds(personIds, PEOPLE_CANDIDATE_DETAILS_BATCH_SIZE).map(
      async (batch) =>
        await cache.query(
          assignReads.details(context, first, batch, scheduleHistory)
        )
    )
  );
  const details = collectCandidateDetails(batches);
  const windowHistory = expandWindowHistory(history, first.planId);
  return slots.map((slot, index) => {
    const candidates = rosters[index];
    return candidates === undefined
      ? []
      : assembleCandidateList({
          candidates,
          windowHistory,
          scheduleHistory,
          details,
          date: slot.date,
          slotTimePreferenceOptionId: slot.timePreferenceOptionId,
        }).people;
  });
};
