import { failureMessage } from "@pcobooster/client/product-client";
import type {
  MyBlockout,
  MyBlockoutInput,
} from "@pcobooster/contracts/http/my-schedule";
import type { MySchedulePage } from "@pcobooster/contracts/http/people-schemas";
import { blockoutEffects } from "@pcobooster/planning-center-models/my-schedule";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import type { MyScheduleEntry } from "@/hooks/use-my-schedule";
import { myScheduledServicesKey } from "@/hooks/use-my-scheduled-services";
import { settleScheduleMutationQueries } from "@/hooks/use-schedule-cache-optimism";
import { dismissFailedSave, showFailedSave } from "@/lib/failed-save-toast";
import { queryKeys, scheduleMutationKey } from "@/lib/query-keys";
import { productClient } from "@/product-client";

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
  readonly entry: MyScheduleEntry;
  readonly answer: "accept" | "decline";
  readonly reason?: string;
}

const answerField = (entry: MyScheduleEntry) => `answer:${entry.id}`;

/** Shows an answer at once, and rereads the schedule if Planning Center refuses it. */
export const useAnswerRequest = () => {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationKey: scheduleMutationKey,
    mutationFn: async ({ entry, answer, reason }: RequestAnswer) =>
      await productClient.run((api) =>
        api.mySchedule.answer({
          params: { scheduleId: entry.id },
          payload: {
            answer,
            reason,
            serviceTypeId: entry.serviceTypeId,
            planId: entry.planId,
          },
        })
      ),
    onMutate: async ({ entry, answer }) => {
      dismissFailedSave(answerField(entry));
      await queryClient.cancelQueries({ queryKey: myScheduledServicesKey() });
      updateEntries(queryClient, (entries) =>
        entries.flatMap((candidate) => {
          if (candidate.id !== entry.id) {
            return [candidate];
          }
          return answer === "accept"
            ? [{ ...candidate, status: "confirmed" }]
            : [];
        })
      );
    },
    onSuccess: (_result, { entry }) => {
      settleScheduleMutationQueries(queryClient, {
        serviceTypeId: entry.serviceTypeId,
        planId: entry.planId,
      });
    },
    onError: (error, request) => {
      showFailedSave({
        field: answerField(request.entry),
        name: `your answer for ${request.entry.serviceTypeName}`,
        error,
        onRetry: () => {
          mutation.mutate(request);
        },
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.myScheduledPlans(),
      });
    },
  });
  return mutation;
};

/** Blocks each stretch in turn. If one is refused, the ones before it stay blocked. */
export const useAddBlockouts = (orgTimeZone: string) => {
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
  return useMutation({
    mutationKey: scheduleMutationKey,
    mutationFn: addInTurn,
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.allBlockouts(),
      });
      // The requests it declined may be on any plan.
      settleScheduleMutationQueries(queryClient, {});
    },
    onError: reportFailure,
  });
};

export const useRemoveBlockout = () => {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.myBlockouts();
  return useMutation({
    mutationFn: async (blockoutId: string) =>
      await productClient.run((api) =>
        api.mySchedule.removeBlockout({ params: { blockoutId } })
      ),
    onMutate: async (blockoutId) => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<MyBlockout[]>(queryKey, (current) =>
        current?.filter(({ id }) => id !== blockoutId)
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.allBlockouts(),
      });
    },
    onError: (error) => {
      reportFailure(error);
      void queryClient.invalidateQueries({ queryKey });
    },
  });
};
