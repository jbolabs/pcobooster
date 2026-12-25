import { failureMessage } from "@pcobooster/client/product-client";
import type {
  MyBlockout,
  MyBlockoutInput,
} from "@pcobooster/contracts/http/my-schedule";
import type { MySchedulePage } from "@pcobooster/contracts/http/people-schemas";
import {
  blockoutEffects,
  formatDaySpan,
} from "@pcobooster/planning-center-models/my-schedule";
import {
  useMutation,
  useMutationState,
  useQueryClient,
} from "@tanstack/react-query";
import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import type { MyScheduleEntry } from "@/hooks/use-my-schedule";
import { myScheduledServicesKey } from "@/hooks/use-my-scheduled-services";
import { settleScheduleMutationQueries } from "@/hooks/use-schedule-cache-optimism";
import {
  dismissFailedSave,
  isWorthRetrying,
  showFailedSave,
} from "@/lib/failed-save-toast";
import { queryKeys, scheduleMutationKey } from "@/lib/query-keys";
import { holdWithUndo } from "@/lib/schedule/hold-with-undo";
import { productClient } from "@/product-client";

const unblockMutationKey = ["my-schedule-unblock"];

const reportFailure = (error: Error) => {
  toast.error(
    failureMessage(error, "Planning Center didn’t save that. Try again.")
  );
};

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
  /** Every position the answer is for, all on one plan. */
  readonly positions: readonly MyScheduleEntry[];
  readonly answer: "accept" | "decline";
  readonly reason?: string;
  /** A day to block once the positions are declined, for the same reason. */
  readonly blockDay?: string;
}

const answerField = (entry: MyScheduleEntry) => `answer:${entry.id}`;

/** Sends each position's answer, and resolves with the ones Planning Center refused. */
const sendAnswers = async ({ positions, answer, reason }: RequestAnswer) => {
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
  ]: readonly MyBlockoutInput[]): Promise<void> => {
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
    mutationFn: addInTurn,
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.allBlockouts(),
      });
      // The requests it declined may be on any plan.
      settleScheduleMutationQueries(queryClient, {});
    },
    onError: (error, spans) => {
      if (form === "open") {
        reportFailure(error);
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
      // Blocking declines what is unanswered that day, so a refused answer is settled first.
      if (blockDay !== undefined && refused.length === 0) {
        addBlockouts.mutate([{ startDay: blockDay, endDay: blockDay, reason }]);
      }
      for (const { entry, error } of refused) {
        showFailedSave({
          field: answerField(entry),
          name:
            positions.length > 1
              ? `your answer for ${entry.serviceTypeName}, ${entry.assignment}`
              : `your answer for ${entry.serviceTypeName}`,
          error,
          onRetry: () => {
            mutation.mutate({ ...request, positions: [entry] });
          },
        });
      }
      if (refused.length > 0) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.myScheduledPlans(),
        });
      }
      const [first] = positions;
      if (first !== undefined && refused.length < positions.length) {
        settleScheduleMutationQueries(queryClient, {
          serviceTypeId: first.serviceTypeId,
          planId: first.planId,
        });
      }
    },
  });
  return mutation;
};

/** Blockouts taken off the page whose removal can still be undone, or isn't saved yet. */
export const useUnblockingIds = (): ReadonlySet<string> =>
  new Set(
    useMutationState({
      filters: { mutationKey: unblockMutationKey, status: "pending" },
      select: ({ state }) => String(state.variables),
    })
  );

/** Unblocks days on screen now, and in Planning Center once the undo window passes. */
export const useUnblockWithUndo = () => {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.myBlockouts();
  return ({ id, ...days }: MyBlockout) => {
    holdWithUndo(
      `blockout:${id}`,
      `Unblocked ${formatDaySpan(days)}`,
      async (undone) => {
        const removal = queryClient.getMutationCache().build(queryClient, {
          mutationKey: unblockMutationKey,
          mutationFn: async (blockoutId: string) => {
            if (await undone) {
              return;
            }
            await productClient.run((api) =>
              api.mySchedule.removeBlockout({ params: { blockoutId } })
            );
            await queryClient.cancelQueries({ queryKey });
            queryClient.setQueryData<MyBlockout[]>(queryKey, (current) =>
              current?.filter((blockout) => blockout.id !== blockoutId)
            );
            void queryClient.invalidateQueries({
              queryKey: queryKeys.allBlockouts(),
            });
          },
        });
        try {
          await removal.execute(id);
        } catch (error) {
          reportFailure(
            error instanceof Error ? error : new Error("Unknown failure")
          );
          void queryClient.invalidateQueries({ queryKey });
        }
      }
    );
  };
};
