import { failureMessage } from "@pcobooster/client/product-client";
import { useMutationState, useQueryClient } from "@tanstack/react-query";
import type { QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";

import { queryKeys } from "@/lib/query-keys";
import { holdWithUndo } from "@/lib/schedule/hold-with-undo";

interface Identified {
  readonly id: string;
}

const unblockMutationKey = ["unblock"];

export const reportUnsaved = (error: Error) => {
  toast.error(
    failureMessage(error, "Planning Center didn’t save that. Try again.")
  );
};

/** Blockouts taken off the page whose removal can still be undone, or isn't saved yet. */
export const useUnblockingIds = (): ReadonlySet<string> =>
  new Set(
    useMutationState({
      filters: { mutationKey: unblockMutationKey, status: "pending" },
      select: ({ state }) => String(state.variables),
    })
  );

/**
 * Unblocks days on screen now, and in Planning Center once the undo window passes. `queryKey`
 * is the list the days are taken from.
 */
export const useUnblockWithUndo = (
  queryKey: QueryKey,
  remove: (blockoutId: string) => Promise<void>
) => {
  const queryClient = useQueryClient();
  return ({ id }: Identified, days: string) => {
    holdWithUndo(`blockout:${id}`, `Unblocked ${days}`, async (undone) => {
      const removal = queryClient.getMutationCache().build(queryClient, {
        mutationKey: unblockMutationKey,
        mutationFn: async (blockoutId: string) => {
          if (await undone) {
            return;
          }
          await remove(blockoutId);
          await queryClient.cancelQueries({ queryKey });
          queryClient.setQueryData<Identified[]>(queryKey, (current) =>
            current?.filter((blockout) => blockout.id !== blockoutId)
          );
          void queryClient.invalidateQueries({
            queryKey: queryKeys.allBlockouts(),
          });
          void queryClient.invalidateQueries({
            queryKey: queryKeys.myBlockouts(),
          });
        },
      });
      try {
        await removal.execute(id);
      } catch (error) {
        reportUnsaved(
          error instanceof Error ? error : new Error("Unknown failure")
        );
        void queryClient.invalidateQueries({ queryKey });
      }
    });
  };
};
