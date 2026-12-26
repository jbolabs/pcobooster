import type { BlockDaysInput } from "@pcobooster/contracts/http/my-schedule";
import type { Blockout } from "@pcobooster/contracts/http/people-schemas";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { settleScheduleMutationQueries } from "@/hooks/use-schedule-cache-optimism";
import {
  reportUnsaved,
  useUnblockWithUndo,
} from "@/hooks/use-unblock-with-undo";
import { queryKeys, scheduleMutationKey } from "@/lib/query-keys";
import { productClient } from "@/product-client";

/** Blocks days for someone else. Planning Center declines what they hadn’t answered on them. */
export const useAddPersonBlockout = (personId: string) => {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.blockouts(personId);
  return useMutation({
    mutationKey: scheduleMutationKey,
    mutationFn: async (spans: readonly BlockDaysInput[]) =>
      await Promise.all(
        spans.map(
          async (payload) =>
            await productClient.run((api) =>
              api.people.addBlockout({ params: { personId }, payload })
            )
        )
      ),
    onSuccess: async (added) => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<Blockout[]>(queryKey, (current) => [
        ...(current ?? []),
        ...added,
      ]);
    },
    onError: reportUnsaved,
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.allBlockouts(),
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.myBlockouts() });
      // The requests it declined may be on any plan.
      settleScheduleMutationQueries(queryClient, { personId });
    },
  });
};

/** Unblocks someone else’s days. */
export const useUnblockPersonWithUndo = (personId: string) =>
  useUnblockWithUndo(queryKeys.blockouts(personId), async (blockoutId) => {
    await productClient.run((api) =>
      api.people.removeBlockout({ params: { personId, blockoutId } })
    );
  });
