import { windowRostersOf } from "@pcobooster/client/window-rosters";
import type {
  MyBlockout,
  MyBlockoutsPage,
} from "@pcobooster/contracts/http/my-schedule";
import type { MySchedulePage } from "@pcobooster/contracts/http/people-schemas";
import {
  formatDaySpan,
  joinPositions,
  listBlockouts,
} from "@pcobooster/planning-center-models/my-schedule";
import type { DaySpan } from "@pcobooster/planning-center-models/my-schedule";
import { useQueryClient } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";

import { failureMessage, useProductClient } from "../../app-shell/queries";
import {
  useVisibleQueries as useQueries,
  useVisibleQuery as useQuery,
} from "../../app-shell/visible-queries";
import { playHaptic } from "../../design/haptics";
import { useOrgTimeZone } from "../../lib/environment";
import { useToasts } from "../../lib/toasts";
import { useOfferUndo } from "../../lib/undo";
import { HeldWrite } from "../plan/held-write";
import { PlanReconciler, realTimer } from "../plan/reconcile";
import { myScheduleReads, withAnswer, withoutBlockedRequests } from "./data";
import type { MyScheduleEntry } from "./data";

interface RequestsToAnswer {
  readonly count: number;
  readonly planIds: ReadonlySet<string>;
}

/** How many requests wait for an answer, and the plans they are on, for Services. */
export const useRequestsToAnswer = (enabled: boolean): RequestsToAnswer => {
  const schedule = useQuery({
    ...myScheduleReads.schedule(useProductClient()),
    enabled,
  });
  const waiting = enabled
    ? joinPositions(schedule.data?.entries ?? []).filter(
        ({ service }) => service.status === "pending"
      )
    : [];
  return {
    count: waiting.length,
    planIds: new Set(waiting.map(({ service }) => service.planId)),
  };
};

/** The person's requests, services, and blocked days, with writes that show at once. */
export const useMySchedule = () => {
  const context = useProductClient();
  const { client, scope } = context;
  const cache = useQueryClient();
  const toasts = useToasts();
  const orgTimeZone = useOrgTimeZone();
  const offerUndo = useOfferUndo();
  const [isBlocking, setIsBlocking] = useState(false);
  /** Blocked days taken off the screen whose removal can still be undone, or isn't saved yet. */
  const [unblocking, setUnblocking] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const held = useRef<HeldWrite | null>(null);
  const isFocused = useIsFocused();
  useEffect(() => {
    if (!isFocused) {
      held.current?.send();
    }
    return () => {
      held.current?.send();
    };
  }, [isFocused]);

  const scheduleQuery = useQuery(myScheduleReads.schedule(context));
  const blockoutsQuery = useQuery(myScheduleReads.blockouts(context));
  const allBlockouts = (blockoutsQuery.data?.blockouts ?? []).filter(
    ({ id }) => !unblocking.has(id)
  );
  const repeating = allBlockouts.filter(({ repeats }) => repeats);
  const dateQueries = useQueries({
    queries: repeating.map(({ id }) =>
      myScheduleReads.blockoutDates(context, id)
    ),
  });
  const datesById = new Map(
    repeating.map(({ id }, index) => [
      id,
      dateQueries[index]?.data?.dates ?? [],
    ])
  );

  const reconciler = useMemo(
    () => new PlanReconciler(cache, realTimer),
    [cache]
  );
  const lists = useMemo(
    () =>
      [
        "people.mySchedule",
        "people.myScheduledPlans",
        "mySchedule.blockouts",
        "people.blockouts",
        "people.blockedTimes",
        "catalog.teamPositions",
      ].map((tag) => ({ queryKey: [scope, tag] })),
    [scope]
  );
  const scheduleKey = myScheduleReads.schedule(context).queryKey;
  const blockoutsKey = myScheduleReads.blockouts(context).queryKey;

  /** Runs a write whose result is already on screen; a refusal rereads what Planning Center has. */
  const save = async (
    write: () => Promise<void>,
    failure = () => "Couldn’t save this change."
  ): Promise<boolean> => {
    reconciler.hold(lists);
    let saved = false;
    try {
      await write();
      playHaptic("success");
      saved = true;
    } catch (error) {
      toasts.showError(failure(), {
        detail: failureMessage(
          error instanceof Error ? error : new Error(String(error))
        ),
      });
      void cache.invalidateQueries({ queryKey: scheduleKey });
      void cache.invalidateQueries({ queryKey: blockoutsKey });
    }
    windowRostersOf(cache).forget();
    reconciler.release(lists);
    return saved;
  };

  /** Answers every position given, and resolves whether all were saved. One that is refused goes back to waiting, named in the error. */
  const answer = async (
    positions: readonly MyScheduleEntry[],
    choice: "accept" | "decline",
    reason?: string
  ): Promise<boolean> => {
    await cache.cancelQueries({ queryKey: scheduleKey });
    cache.setQueryData<MySchedulePage>(scheduleKey, (current) => {
      let next = current;
      for (const { id } of positions) {
        next = next === undefined ? next : withAnswer(next, id, choice);
      }
      return next;
    });
    let refused: readonly MyScheduleEntry[] = [];
    return await save(
      async () => {
        const results = await Promise.allSettled(
          positions.map(
            async ({ id, serviceTypeId, planId }) =>
              await client.run((api) =>
                api.mySchedule.answer({
                  params: { scheduleId: id },
                  payload: { answer: choice, reason, serviceTypeId, planId },
                })
              )
          )
        );
        refused = positions.filter(
          (_, index) => results[index]?.status === "rejected"
        );
        const failure = results.find(({ status }) => status === "rejected");
        if (failure?.status === "rejected") {
          throw failure.reason;
        }
      },
      () =>
        refused.length < positions.length
          ? `Couldn’t save your answer for ${refused
              .map(({ assignment }) => assignment)
              .join(" and ")}.`
          : "Couldn’t save your answer."
    );
  };

  /** Resolves whether the days were blocked; they show once Planning Center has them. */
  const block = async (span: DaySpan, reason?: string): Promise<boolean> => {
    setIsBlocking(true);
    const saved = await save(
      async () => {
        const blockout = await client.run((api) =>
          api.mySchedule.addBlockout({ payload: { ...span, reason } })
        );
        await cache.cancelQueries({ queryKey: blockoutsKey });
        cache.setQueryData<MyBlockoutsPage>(blockoutsKey, (current) => ({
          blockouts: [...(current?.blockouts ?? []), blockout],
          nextOffset: null,
        }));
        await cache.cancelQueries({ queryKey: scheduleKey });
        cache.setQueryData<MySchedulePage>(scheduleKey, (current) =>
          current === undefined
            ? current
            : withoutBlockedRequests(current, blockout, orgTimeZone)
        );
      },
      () => `Couldn’t block ${formatDaySpan(span)}.`
    );
    setIsBlocking(false);
    return saved;
  };

  /** Takes the days off the screen now, and off Planning Center once Undo is gone. */
  const unblock = (blockout: MyBlockout) => {
    const waiting = new HeldWrite();
    held.current = waiting;
    setUnblocking((current) => new Set([...current, blockout.id]));
    offerUndo(`Unblocked ${formatDaySpan(blockout)}`, waiting);
    void (async () => {
      if (await waiting.released) {
        await save(async () => {
          await client.run((api) =>
            api.mySchedule.removeBlockout({
              params: { blockoutId: blockout.id },
            })
          );
          await cache.cancelQueries({ queryKey: blockoutsKey });
          cache.setQueryData<MyBlockoutsPage>(blockoutsKey, (current) =>
            current === undefined
              ? current
              : {
                  ...current,
                  blockouts: current.blockouts.filter(
                    ({ id }) => id !== blockout.id
                  ),
                }
          );
        });
      }
      setUnblocking(
        (current) => new Set([...current].filter((id) => id !== blockout.id))
      );
    })();
  };

  const entries = scheduleQuery.data?.entries ?? [];
  const failedBlockouts = [blockoutsQuery, ...dateQueries].find(
    ({ isError }) => isError
  );
  return {
    orgTimeZone,
    entries,
    pending: entries.filter(({ status }) => status === "pending"),
    confirmed: entries.filter(({ status }) => status === "confirmed"),
    blockouts: listBlockouts(allBlockouts, datesById),
    /** Every blocked stretch, with repeating blockouts expanded to their dates. */
    blockedDates: [
      ...allBlockouts.filter(({ repeats }) => !repeats),
      ...[...datesById.values()].flat(),
    ] satisfies DaySpan[],
    isLoaded: scheduleQuery.data !== undefined,
    /** Whether `blockedDates` holds every one of them. */
    knowsBlocked: [blockoutsQuery, ...dateQueries].every(
      ({ data }) => data !== undefined
    ),
    scheduleError:
      scheduleQuery.error === null ? null : failureMessage(scheduleQuery.error),
    blockoutsError:
      failedBlockouts === undefined || failedBlockouts.error === null
        ? null
        : failureMessage(failedBlockouts.error),
    retrySchedule: () => {
      void scheduleQuery.refetch();
    },
    retryBlockouts: () => {
      void failedBlockouts?.refetch();
    },
    refresh: async () => {
      await Promise.all(
        [scheduleQuery, blockoutsQuery, ...dateQueries].map(
          async (query) => await query.refetch()
        )
      );
    },
    isBlocking,
    answer,
    block,
    unblock,
  };
};

export type MyScheduleModel = ReturnType<typeof useMySchedule>;
