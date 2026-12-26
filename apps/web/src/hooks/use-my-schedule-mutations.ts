import type {
  MyBlockout,
  BlockDaysInput,
} from "@pcobooster/contracts/http/my-schedule";
import type { MySchedulePage } from "@pcobooster/contracts/http/people-schemas";
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import {
  blockoutEffects,
  formatDaySpan,
} from "@pcobooster/planning-center-models/my-schedule";
import type { MyScheduleService } from "@pcobooster/planning-center-models/my-schedule";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { acceptMutationKey } from "@/hooks/use-my-schedule";
import type { MyScheduleEntry } from "@/hooks/use-my-schedule";
import { myScheduledServicesKey } from "@/hooks/use-my-scheduled-services";
import { settleScheduleMutationQueries } from "@/hooks/use-schedule-cache-optimism";
import {
  reportUnsaved,
  useUnblockWithUndo,
} from "@/hooks/use-unblock-with-undo";
import {
  dismissFailedSave,
  isWorthRetrying,
  showFailedSave,
} from "@/lib/failed-save-toast";
import { queryKeys, scheduleMutationKey } from "@/lib/query-keys";
import { sendHeldRemovals } from "@/lib/schedule/held-removals";
import { holdWithUndo } from "@/lib/schedule/hold-with-undo";
import { productClient } from "@/product-client";

const updateEntries = (
  queryClient: QueryClient,
  update: (entries: MyScheduleEntry[]) => MyScheduleEntry[]
) => {
  queryClient.setQueryData<InfiniteData<MySchedulePage, number>>(
    myScheduledServicesKey(),
    (data) =>
      data === undefined
        ? data
        : {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              entries: update(page.entries),
            })),
          }
  );
};

interface RequestAnswer {
  /** Every position the answer is for, on one plan or several. */
  readonly positions: readonly MyScheduleEntry[];
  readonly answer: "accept" | "decline";
  readonly reason?: string;
  /** A day to block once the positions are declined, for the same reason. */
  readonly blockDay?: string;
  /** Sent from inside its own undo window, so it must not wait for that window to end. */
  readonly held?: boolean;
}

const answerField = (entry: MyScheduleEntry) => `answer:${entry.id}`;

/** Sends each position's answer, and resolves with the ones Planning Center refused. */
const sendAnswers = async ({
  positions,
  answer,
  reason,
  held = false,
}: RequestAnswer) => {
  // Declining something just accepted must reach Planning Center after the acceptance.
  if (!held) {
    await sendHeldRemovals();
  }
  const results = await Promise.allSettled(
    positions.map(
      async ({ id, serviceTypeId, planId }) =>
        await productClient.run((api) =>
          api.mySchedule.answer({
            params: { scheduleId: id },
            payload: { answer, reason, serviceTypeId, planId },
          })
        )
    )
  );
  return positions.flatMap((entry, index) => {
    const result = results[index];
    if (result?.status !== "rejected") {
      return [];
    }
    const cause: unknown = result.reason;
    const error = cause instanceof Error ? cause : new Error(String(cause));
    return [{ entry, error }];
  });
};

/** Blocks each stretch in turn. If one is refused, the ones before it stay blocked. */
export const useAddBlockouts = (
  orgTimeZone: string,
  /** Whether what was typed is still there to send again after a failure. */
  form: "open" | "gone" = "open"
) => {
  const queryClient = useQueryClient();
  const showBlockout = async (blockout: MyBlockout) => {
    await queryClient.cancelQueries({ queryKey: queryKeys.myBlockouts() });
    queryClient.setQueryData<MyBlockout[]>(
      queryKeys.myBlockouts(),
      (current) => [...(current ?? []), blockout]
    );
    updateEntries(queryClient, (entries) => {
      const { declined } = blockoutEffects(blockout, entries, orgTimeZone);
      const declinedIds = new Set(declined.map(({ id }) => id));
      return entries.filter(({ id }) => !declinedIds.has(id));
    });
  };
  // One at a time: they share the person's Planning Center rate limit.
  const addInTurn = async ([
    next,
    ...rest
  ]: readonly BlockDaysInput[]): Promise<void> => {
    if (next === undefined) {
      return;
    }
    await showBlockout(
      await productClient.run((api) =>
        api.mySchedule.addBlockout({ payload: next })
      )
    );
    await addInTurn(rest);
  };
  const mutation = useMutation({
    mutationKey: scheduleMutationKey,
    mutationFn: async (spans: readonly BlockDaysInput[]) => {
      // Planning Center declines what is still unanswered on a blocked day.
      await sendHeldRemovals();
      await addInTurn(spans);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.allBlockouts(),
      });
      // The requests it declined may be on any plan.
      settleScheduleMutationQueries(queryClient, {});
    },
    onError: (error, spans) => {
      if (form === "open") {
        reportUnsaved(error);
        return;
      }
      toast.error(`Couldn’t block ${spans.map(formatDaySpan).join(", ")}.`, {
        duration: Infinity,
        closeButton: true,
        action: isWorthRetrying(error)
          ? {
              label: "Try again",
              onClick: () => {
                mutation.mutate(spans);
              },
            }
          : undefined,
      });
    },
  });
  return mutation;
};

/** Shows an answer at once, and rereads the schedule if Planning Center refuses any of it. */
export const useAnswerRequest = (orgTimeZone: string) => {
  const queryClient = useQueryClient();
  const addBlockouts = useAddBlockouts(orgTimeZone, "gone");
  const mutation = useMutation({
    mutationKey: scheduleMutationKey,
    mutationFn: sendAnswers,
    onMutate: async ({ positions, answer }) => {
      for (const entry of positions) {
        dismissFailedSave(answerField(entry));
      }
      await queryClient.cancelQueries({ queryKey: myScheduledServicesKey() });
      const answered = new Set(positions.map(({ id }) => id));
      updateEntries(queryClient, (entries) =>
        entries.flatMap((candidate) => {
          if (!answered.has(candidate.id)) {
            return [candidate];
          }
          return answer === "accept"
            ? [{ ...candidate, status: "confirmed" }]
            : [];
        })
      );
    },
    onSuccess: (refused, request) => {
      const { positions, reason, blockDay } = request;
      const planIds = new Set(positions.map(({ planId }) => planId));
      // Blocking declines what is unanswered that day, so a refused answer is settled first.
      if (blockDay !== undefined && refused.length === 0) {
        addBlockouts.mutate([{ startDay: blockDay, endDay: blockDay, reason }]);
      }
      for (const { entry, error } of refused) {
        showFailedSave({
          field: answerField(entry),
          name: `your answer for ${[
            entry.serviceTypeName,
            ...(positions.length > planIds.size ? [entry.assignment] : []),
            ...(planIds.size > 1
              ? [
                  formatCalendarDateLabel(
                    entry.sortDate,
                    orgTimeZone,
                    "monthDay"
                  ),
                ]
              : []),
          ].join(", ")}`,
          error,
          onRetry: () => {
            mutation.mutate({ ...request, positions: [entry], held: false });
          },
        });
      }
      if (refused.length > 0) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.myScheduledPlans(),
        });
      }
      const refusedIds = new Set(refused.map(({ entry }) => entry.id));
      const changed = new Map(
        positions.flatMap(({ id, planId, serviceTypeId }) =>
          refusedIds.has(id) ? [] : [[planId, serviceTypeId] as const]
        )
      );
      for (const [planId, serviceTypeId] of changed) {
        settleScheduleMutationQueries(queryClient, { serviceTypeId, planId });
      }
    },
  });
  return mutation;
};

/** Accepts several requests at once on screen, and in Planning Center once the undo window passes. */
export const useAcceptWithUndo = (orgTimeZone: string) => {
  const queryClient = useQueryClient();
  const answerRequest = useAnswerRequest(orgTimeZone);
  return (requests: readonly MyScheduleService<MyScheduleEntry>[]) => {
    const positions = requests.flatMap((request) => request.positions);
    const ids = positions.map(({ id }) => id);
    holdWithUndo(
      `accept:${ids.join(",")}`,
      `Accepted ${requests.length} requests`,
      async (undone) => {
        const acceptance = queryClient.getMutationCache().build(queryClient, {
          mutationKey: acceptMutationKey,
          mutationFn: async (_ids: readonly string[]) => {
            if (await undone) {
              return;
            }
            await answerRequest.mutateAsync({
              positions,
              answer: "accept",
              held: true,
            });
          },
        });
        await acceptance.execute(ids);
      }
    );
  };
};

/** Unblocks the signed-in person's own days. */
export const useUnblockMeWithUndo = () => {
  const unblock = useUnblockWithUndo(
    queryKeys.myBlockouts(),
    async (blockoutId) => {
      await productClient.run((api) =>
        api.mySchedule.removeBlockout({ params: { blockoutId } })
      );
    }
  );
  return (blockout: MyBlockout) => {
    unblock(blockout, formatDaySpan(blockout));
  };
};
