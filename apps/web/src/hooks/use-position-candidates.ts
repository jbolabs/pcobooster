import {
  batchHasAnswered,
  callForQuery,
  isQueryFresh,
  speculativeQuery,
} from "@pcobooster/client/query";
import { windowRostersOf } from "@pcobooster/client/window-rosters";
import type {
  CandidateDetailsBatch,
  PlanWindowHistoryBatch,
  PositionCandidates,
} from "@pcobooster/contracts/http/people-schemas";
import { PEOPLE_CANDIDATE_DETAILS_BATCH_SIZE } from "@pcobooster/contracts/people";
import {
  assembleCandidateList,
  CANDIDATE_DETAILS_BATCH_CONCURRENCY,
  candidateDetailsAdvanced,
  chunkPersonIds,
  collectCandidateDetails,
  expandWindowHistory,
  needsScheduleHistory,
  planCandidateDetailsBatches,
  prefetchCandidateDetailBatches,
  readPlanWindowHistory,
} from "@pcobooster/planning-center-models/candidate-list";
import type {
  CandidateDetail,
  CandidateListProgress,
} from "@pcobooster/planning-center-models/candidate-list";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type { PersonWithAvailability } from "@pcobooster/planning-center-models/types";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  QueryClient,
  QueryFunctionContext,
  UseQueryResult,
} from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";

import { loadServiceTypes } from "@/hooks/use-service-types";
import { isWaiting } from "@/lib/is-waiting";
import { readFailureOf } from "@/lib/load-failure";
import type { LoadFailure } from "@/lib/load-failure";
import {
  readCachedCandidateAvailability,
  readCachedPlanWindowHistory,
  readCachedPositionCandidates,
  writeCachedCandidateAvailability,
  writeCachedPlanWindowHistory,
  writeCachedPositionCandidates,
} from "@/lib/position-candidates-cache";
import {
  hydrateQueryFromCache,
  useHydrateQueryFromCache,
} from "@/lib/query-cache-hydration";
import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

/**
 * The selected plan's roster rarely changes behind the scheduler's back, and this app's
 * schedule writes refresh it, so candidates, like the history and blockouts they are scored
 * with, stay fresh as long as the server keeps them.
 */
const CANDIDATE_LIST_STALE_TIME_MS = 5 * 60 * 1000;

const currentTime = () => Date.now();

/** A position on a plan: what the Assign view lists candidates for. */
export interface CandidateSlot {
  serviceTypeId: string;
  teamId: string | null;
  positionId: string;
  planId: string;
  /** The plan's sort instant as an ISO string. */
  dateKey: string;
  /** The service time the slot is needed for; ranks people who prefer other times lower. */
  timePreferenceOptionId?: string | null;
}

export const toPlanDateKey = (date: Date | string | null): string | null => {
  if (date === null || date === "") {
    return null;
  }
  const instant = date instanceof Date ? date : new Date(date);
  return Number.isNaN(instant.getTime()) ? null : instant.toISOString();
};

export const createPositionCandidatesQueryOptions = ({
  serviceTypeId,
  teamId,
  positionId,
  planId,
}: CandidateSlot) => ({
  queryKey: queryKeys.positionCandidates(
    serviceTypeId,
    teamId,
    positionId,
    planId
  ),
  queryFn: async (
    context: QueryFunctionContext
  ): Promise<PositionCandidates> => {
    const candidates = await callForQuery(context, productClient, (api) =>
      api.people.positionCandidates({
        params: { serviceTypeId, positionId, planId },
        query: { teamId: isNonEmptyString(teamId) ? teamId : undefined },
      })
    );
    writeCachedPositionCandidates(
      serviceTypeId,
      teamId,
      positionId,
      planId,
      candidates
    );
    return candidates;
  },
  staleTime: CANDIDATE_LIST_STALE_TIME_MS,
});

/** History from the rosters around one plan date; every position and plan on it shares it. */
export const createPlanWindowHistoryQueryOptions = (dateKey: string) => ({
  queryKey: queryKeys.planWindowHistory(dateKey),
  queryFn: async (
    context: QueryFunctionContext
  ): Promise<PlanWindowHistoryBatch[]> => {
    const serviceTypes = await loadServiceTypes(context.client);
    // Each call is its own Worker invocation within the per-call request budget, and each
    // takes the query's priority at the time it is sent.
    const rosters = windowRostersOf(context.client).startRead();
    const calls = await readPlanWindowHistory(
      serviceTypes.map(({ id }) => id),
      async (serviceTypeId, continuation) =>
        rosters.complete(
          serviceTypeId,
          await callForQuery(context, productClient, (api) =>
            api.people.planWindowHistory({
              payload: {
                date: dateKey,
                serviceTypeId,
                knownPlanIds: rosters.knownPlanIds(serviceTypeId),
                continuation,
              },
            })
          )
        )
    );
    writeCachedPlanWindowHistory(dateKey, calls);
    return calls;
  },
  staleTime: CANDIDATE_LIST_STALE_TIME_MS,
});

interface CandidateDetailsRequest {
  serviceTypeId: string;
  personIds: readonly string[];
  planId: string;
  dateKey: string;
  scheduleHistory: boolean;
}

/**
 * Follows `deferredPersonIds` (with `continuation`) until the batch is complete. Every call
 * details someone or reads another of someone's pages.
 */
const fetchCandidateDetails = async (
  {
    personIds,
    serviceTypeId,
    planId,
    dateKey,
    scheduleHistory,
  }: CandidateDetailsRequest,
  context: QueryFunctionContext,
  continuation?: CandidateDetailsBatch["continuation"]
): Promise<CandidateDetail[]> => {
  const batch = await callForQuery(context, productClient, (api) =>
    api.people.candidateDetails({
      params: { planId },
      payload: {
        personIds: [...personIds],
        serviceTypeId,
        date: dateKey,
        scheduleHistory,
        continuation,
      },
    })
  );
  const deferred = batch.deferredPersonIds;
  if (deferred.length === 0) {
    return batch.people;
  }
  if (!candidateDetailsAdvanced(continuation, batch)) {
    throw new Error("Candidate details made no progress.");
  }
  return [
    ...batch.people,
    ...(await fetchCandidateDetails(
      { personIds: deferred, serviceTypeId, planId, dateKey, scheduleHistory },
      context,
      batch.continuation
    )),
  ];
};

export const createCandidateDetailsQueryOptions = (
  request: CandidateDetailsRequest
) => ({
  queryKey: queryKeys.candidateDetails(
    request.dateKey,
    request.planId,
    request.scheduleHistory,
    request.personIds
  ),
  queryFn: async (context: QueryFunctionContext) => {
    const details = await fetchCandidateDetails(request, context);
    if (!request.scheduleHistory) {
      writeCachedCandidateAvailability(request, details);
    }
    return details;
  },
  staleTime: CANDIDATE_LIST_STALE_TIME_MS,
});

const detailBatchesFor = (candidates: PositionCandidates | undefined) =>
  planCandidateDetailsBatches(candidates, PEOPLE_CANDIDATE_DETAILS_BATCH_SIZE);

/**
 * Loads a slot's whole candidate list ahead of a click: candidates, then the shared window
 * history and the candidates' details. Cached parts are not fetched again. Every call is
 * speculative until the slot's list is on screen.
 */
export const prefetchPositionCandidates = async (
  queryClient: QueryClient,
  slot: CandidateSlot
): Promise<void> => {
  const candidates = await queryClient.query(
    speculativeQuery(createPositionCandidatesQueryOptions(slot))
  );
  const detailsFor = async (scheduleHistory: boolean) => {
    await prefetchCandidateDetailBatches(
      detailBatchesFor(candidates),
      async (personIds) => {
        await queryClient.query(
          speculativeQuery(
            createCandidateDetailsQueryOptions({
              personIds,
              serviceTypeId: slot.serviceTypeId,
              planId: slot.planId,
              dateKey: slot.dateKey,
              scheduleHistory,
            })
          )
        );
      }
    );
  };
  const [windowCalls] = await Promise.all([
    queryClient.query(
      speculativeQuery(createPlanWindowHistoryQueryOptions(slot.dateKey))
    ),
    detailsFor(false),
  ]);
  if (needsScheduleHistory(windowCalls)) {
    await detailsFor(true);
  }
};

/** True when a slot's candidates and the window history are cached and fresh. */
export const isPositionCandidatesFresh = (
  queryClient: QueryClient,
  slot: CandidateSlot
): boolean =>
  isQueryFresh(
    queryClient,
    queryKeys.positionCandidates(
      slot.serviceTypeId,
      slot.teamId,
      slot.positionId,
      slot.planId
    ),
    CANDIDATE_LIST_STALE_TIME_MS
  ) &&
  isQueryFresh(
    queryClient,
    queryKeys.planWindowHistory(slot.dateKey),
    CANDIDATE_LIST_STALE_TIME_MS
  );

/** Windows around several dates as one; rosters that fall in two of them count once. */
const readWindows = async (
  queryClient: QueryClient,
  dateKeys: readonly string[]
): Promise<PlanWindowHistoryBatch[]> => {
  const windows = await Promise.all(
    dateKeys.map(
      async (dateKey) =>
        await queryClient.query(createPlanWindowHistoryQueryOptions(dateKey))
    )
  );
  return windows.flat();
};

/**
 * Scored candidates for several slots on one plan, in the order given. People on more than one
 * roster are detailed once, so filling a whole plan costs little more than its rosters.
 */
export const loadScoredCandidates = async (
  queryClient: QueryClient,
  slots: readonly CandidateSlot[],
  /** The plan dates whose surrounding four weeks supply the history; the slots' own by default. */
  historyDateKeys?: readonly string[]
): Promise<PersonWithAvailability[][]> => {
  const [first] = slots;
  if (first === undefined) {
    return [];
  }
  const { serviceTypeId, planId, dateKey } = first;
  const [windowCalls, ...rosters] = await Promise.all([
    readWindows(queryClient, historyDateKeys ?? [dateKey]),
    ...slots.map(
      async (slot) =>
        await queryClient.query(createPositionCandidatesQueryOptions(slot))
    ),
  ]);
  const scheduleHistory = needsScheduleHistory(windowCalls);
  const personIds = [
    ...new Set(
      rosters.flatMap(({ candidates }) => candidates.map(({ id }) => id))
    ),
  ];
  const batches: CandidateDetail[][] = [];
  await prefetchCandidateDetailBatches(
    chunkPersonIds(personIds, PEOPLE_CANDIDATE_DETAILS_BATCH_SIZE),
    async (batch) => {
      batches.push(
        await queryClient.query(
          createCandidateDetailsQueryOptions({
            personIds: batch,
            serviceTypeId,
            planId,
            dateKey,
            scheduleHistory,
          })
        )
      );
    }
  );
  const details = collectCandidateDetails(batches);
  const windowHistory = expandWindowHistory(windowCalls, planId);
  return slots.map((slot, index) => {
    const candidates = rosters[index];
    return candidates === undefined
      ? []
      : assembleCandidateList({
          candidates,
          windowHistory,
          scheduleHistory,
          details,
          date: dateKey,
          slotTimePreferenceOptionId: slot.timePreferenceOptionId ?? null,
        }).people;
  });
};

/** Detail batches as one value; TanStack keeps it stable while no batch changes. */
const combineDetailQueries = (
  results: readonly UseQueryResult<CandidateDetail[]>[]
) => ({
  details: collectCandidateDetails(results.map(({ data }) => data)),
  reads: results.map(({ data, error, isFetching, refetch }) => ({
    data,
    error,
    isFetching,
    refetch,
  })),
});

/**
 * How long the list stays on its skeleton after the candidates arrive, waiting for scores.
 * The list sorts itself by score once history and availability land, so showing it sooner
 * means showing it in name order and reshuffling it under the pointer. Warm plans usually
 * score within this; a slow cold load shows the list in name order rather than keep waiting.
 */
const SCORE_HOLD_MS = 1500;

export interface PositionCandidateList {
  /** Candidates as far as their parts have arrived; undefined until candidates load. */
  people: ReturnType<typeof assembleCandidateList>["people"] | undefined;
  /** Scores exist and people are sorted; until then the list keeps a stable order. */
  complete: boolean;
  progress: CandidateListProgress | undefined;
  /** No candidates to show yet, or they are held briefly for their scores. */
  isLoading: boolean;
  /** Candidates are showing while history or availability still loads. */
  isEnriching: boolean;
  isFetching: boolean;
  /** Why there is no list at all; null while one shows or is on its way. */
  listFailure: LoadFailure | null;
  /** Why some history or availability is missing from the list. */
  partFailure: LoadFailure | null;
  /** The weeks around the plan didn't load, so an empty history means nothing. */
  historyUnknown: boolean;
}

/**
 * True while a slot's list waits (up to `SCORE_HOLD_MS`) for its scores. Once the slot's list
 * has shown, sorted or with a failed part, a Retry that puts a part back to pending keeps it on
 * screen instead of holding again.
 */
const useScoreHold = (
  holdKey: string | null,
  hasList: boolean,
  isEnriching: boolean
): boolean => {
  const [releasedHoldKey, setReleasedHoldKey] = useState<string | null>(null);
  if (hasList && !isEnriching && releasedHoldKey !== holdKey) {
    setReleasedHoldKey(holdKey);
  }
  useEffect(() => {
    // Releases the hold for this slot only if it was still waiting when the time ran out.
    const timer = setTimeout(() => {
      if (isEnriching) {
        setReleasedHoldKey(holdKey);
      }
    }, SCORE_HOLD_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [holdKey, isEnriching]);
  return isEnriching && releasedHoldKey !== holdKey;
};

/**
 * The Assign view's candidate list, loaded progressively: candidates first (about 3 Planning
 * Center requests), then the plan-window history and candidate details in parallel, each
 * split into calls that stay within the per-call budget. The list waits briefly for its scores
 * (`SCORE_HOLD_MS`); past that it renders in a stable order and fills in scores, labels, and
 * blocked state as the rest lands.
 */
export const usePositionCandidates = (slot: CandidateSlot | null) => {
  const queryClient = useQueryClient();
  const enabled = slot !== null;
  const candidatesOptions = createPositionCandidatesQueryOptions(
    slot ?? {
      serviceTypeId: "",
      teamId: null,
      positionId: "",
      planId: "",
      dateKey: "",
    }
  );
  const historyOptions = createPlanWindowHistoryQueryOptions(
    slot?.dateKey ?? ""
  );
  const readCandidatesCache = useCallback(
    () =>
      slot === null
        ? undefined
        : readCachedPositionCandidates(
            slot.serviceTypeId,
            slot.teamId,
            slot.positionId,
            slot.planId
          ),
    [slot]
  );
  const readHistoryCache = useCallback(
    () =>
      slot === null ? undefined : readCachedPlanWindowHistory(slot.dateKey),
    [slot]
  );
  useHydrateQueryFromCache(candidatesOptions.queryKey, readCandidatesCache);
  useHydrateQueryFromCache(historyOptions.queryKey, readHistoryCache);

  const candidatesQuery = useQuery({ ...candidatesOptions, enabled });
  const historyQuery = useQuery({ ...historyOptions, enabled });
  const candidates = candidatesQuery.data;
  const windowCalls = historyQuery.data;
  const scheduleHistory = needsScheduleHistory(windowCalls);

  const batches = useMemo(() => detailBatchesFor(candidates), [candidates]);
  const detailsOptions = useMemo(
    () =>
      slot === null
        ? []
        : batches.map((personIds) =>
            createCandidateDetailsQueryOptions({
              personIds,
              serviceTypeId: slot.serviceTypeId,
              planId: slot.planId,
              dateKey: slot.dateKey,
              scheduleHistory,
            })
          ),
    [batches, scheduleHistory, slot]
  );
  // Saved availability seeds its queries before `useQueries` reads them; see
  // `useHydrateQueryFromCache`.
  if (slot !== null && !scheduleHistory) {
    for (const [index, personIds] of batches.entries()) {
      const options = detailsOptions[index];
      if (options !== undefined) {
        hydrateQueryFromCache(queryClient, options.queryKey, () =>
          readCachedCandidateAvailability(slot, personIds)
        );
      }
    }
  }

  // Fixed for the visit: details fetched since mount stay answered as they age.
  const freshSince = useMemo(
    () => currentTime() - CANDIDATE_LIST_STALE_TIME_MS,
    []
  );
  const detailQueries = useQueries({
    queries: detailsOptions.map((options, index) => {
      const gate = detailsOptions[index - CANDIDATE_DETAILS_BATCH_CONCURRENCY];
      return {
        ...options,
        // Start a batch once the one `concurrency` places ahead has answered.
        enabled:
          gate === undefined ||
          batchHasAnswered(
            queryClient.getQueryState(gate.queryKey),
            freshSince
          ),
      };
    }),
    combine: combineDetailQueries,
  });
  const { details } = detailQueries;
  const windowHistory = useMemo(
    () =>
      slot === null ? undefined : expandWindowHistory(windowCalls, slot.planId),
    [slot, windowCalls]
  );
  const list = useMemo(
    () =>
      candidates === undefined || slot === null
        ? undefined
        : assembleCandidateList({
            candidates,
            windowHistory,
            scheduleHistory,
            details,
            date: slot.dateKey,
            slotTimePreferenceOptionId: slot.timePreferenceOptionId ?? null,
          }),
    [candidates, details, scheduleHistory, slot, windowHistory]
  );

  const complete = list?.complete ?? false;
  const partFailure = readFailureOf([historyQuery, ...detailQueries.reads]);
  const isEnriching = list !== undefined && !complete && partFailure === null;
  const isHoldingForScores = useScoreHold(
    slot === null ? null : `${slot.planId}:${slot.teamId}:${slot.positionId}`,
    list !== undefined,
    isEnriching
  );
  return {
    people: list?.people,
    complete,
    progress: list?.progress,
    isLoading: isWaiting(candidatesQuery) || isHoldingForScores,
    isEnriching,
    isFetching:
      candidatesQuery.isFetching ||
      historyQuery.isFetching ||
      detailQueries.reads.some(({ isFetching }) => isFetching),
    listFailure: readFailureOf([candidatesQuery]),
    partFailure,
    historyUnknown: readFailureOf([historyQuery]) !== null,
  } satisfies PositionCandidateList;
};
