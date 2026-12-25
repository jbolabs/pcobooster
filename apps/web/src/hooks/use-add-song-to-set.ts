import { failureMessage } from "@pcobooster/client/product-client";
import {
  createOptimisticSongPlanItem,
  insertPlanItem,
  nextPlanItemSequence,
} from "@pcobooster/planning-center-models/plan-item-order";
import type {
  PlanItem,
  SongCatalogEntry,
} from "@pcobooster/planning-center-models/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { createSongOptionsQueryOptions } from "@/hooks/use-song-options";
import { newSongItem } from "@/lib/new-song-item";
import { confirmPlanItemCreation } from "@/lib/plan-item-creation";
import {
  applyPlanItemsOptimisticUpdate,
  discardPlanItemsSnapshot,
  failedPlanItemsChange,
  restorePlanItemsSnapshot,
  settlePlanItemsQuery,
} from "@/lib/plan-items-query-state";
import type { PlanItemsOptimisticSnapshot } from "@/lib/plan-items-query-state";
import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

/** Long enough to see where the song went and take it back. */
const UNDO_MS = 8000;

interface SetAddress {
  readonly serviceTypeId: string;
  readonly planId: string;
}

const changeOf = (songId: string) =>
  ({ kind: "item", songIds: [songId], filesChanged: true }) as const;

/** The keys and arrangements it was used with, or null: a song can be added without them. */
const songOptionsOf = async (
  queryClient: QueryClient,
  songId: string,
  serviceTypeId: string
) => {
  try {
    return await queryClient.query(
      createSongOptionsQueryOptions(songId, serviceTypeId)
    );
  } catch {
    return null;
  }
};

/** Takes back a song just added. */
const removeAdded = async (
  queryClient: QueryClient,
  { serviceTypeId, planId }: SetAddress,
  item: PlanItem,
  songId: string
) => {
  const queryKey = queryKeys.planItems(serviceTypeId, planId);
  await queryClient.cancelQueries({ queryKey });
  queryClient.setQueryData<PlanItem[]>(queryKey, (current) =>
    current?.filter(({ id }) => id !== item.id)
  );
  try {
    await productClient.run((api) =>
      api.planItems.delete({
        params: { itemId: item.id, serviceTypeId, planId },
      })
    );
  } catch {
    queryClient.setQueryData<PlanItem[]>(queryKey, (current = []) =>
      insertPlanItem(current, item)
    );
    toast.error(`Couldn’t remove “${item.title}”.`);
  }
  settlePlanItemsQuery(queryClient, queryKey, changeOf(songId));
};

/**
 * Adds songs to the end of one set, shown there at once. Songs added in a row are saved one
 * after another, so they land in the order they were chosen.
 */
export const useAddSongToSet = (
  { serviceTypeId, planId }: SetAddress,
  dateLabel: string
) => {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.planItems(serviceTypeId, planId);
  return useMutation<
    PlanItem,
    Error,
    { song: SongCatalogEntry; optimisticItemId: string },
    { snapshot: PlanItemsOptimisticSnapshot }
  >({
    mutationKey: queryKey,
    scope: { id: `plan-items:${JSON.stringify([serviceTypeId, planId])}` },
    onMutate: async ({ song, optimisticItemId }) => {
      await queryClient.cancelQueries({ queryKey });
      return {
        snapshot: applyPlanItemsOptimisticUpdate(
          queryClient,
          queryKey,
          (current) =>
            insertPlanItem(
              current,
              createOptimisticSongPlanItem(
                optimisticItemId,
                song,
                nextPlanItemSequence(current)
              )
            )
        ),
      };
    },
    mutationFn: async ({ song, optimisticItemId }) => {
      const options = await songOptionsOf(queryClient, song.id, serviceTypeId);
      const created = await productClient.run((api) =>
        api.planItems.create({
          params: { serviceTypeId, planId },
          payload: newSongItem(song, options),
        })
      );
      const { item } = await confirmPlanItemCreation({
        queryClient,
        queryKey,
        item: created,
        optimisticItemId,
        // Planning Center puts a new item at the end, which is where it belongs.
        place: async () => {
          await Promise.resolve();
        },
      });
      return item;
    },
    onSuccess: (item, { song }) => {
      toast(`Added “${song.title}” to ${dateLabel}`, {
        duration: UNDO_MS,
        action: {
          label: "Undo",
          onClick: () => {
            void removeAdded(
              queryClient,
              { serviceTypeId, planId },
              item,
              song.id
            );
          },
        },
      });
    },
    onError: (error, { song }, context) => {
      restorePlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      toast.error(failureMessage(error, `Couldn’t add “${song.title}”.`));
    },
    onSettled: (_item, error, { song }, context) => {
      discardPlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      const added = changeOf(song.id);
      settlePlanItemsQuery(
        queryClient,
        queryKey,
        error === null ? added : failedPlanItemsChange(error, added)
      );
    },
  });
};
