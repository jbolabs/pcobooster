import { failureMessage } from "@pcobooster/client/product-client";
import {
  createOptimisticSongPlanItem,
  insertPlanItem,
} from "@pcobooster/planning-center-models/plan-item-order";
import type { SungItem } from "@pcobooster/planning-center-models/recent-sets";
import { withSongsPlaced } from "@pcobooster/planning-center-models/song-place";
import type {
  PlanItem,
  PlanTime,
  SongCatalogEntry,
} from "@pcobooster/planning-center-models/types";
import {
  mutationOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { createSongOptionsQueryOptions } from "@/hooks/use-song-options";
import { newSongItem, songItemAgain } from "@/lib/new-song-item";
import { placeAddedSongs } from "@/lib/place-added-songs";
import { confirmPlanItemCreation } from "@/lib/plan-item-creation";
import {
  applyPlanItemsOptimisticUpdate,
  changePlanItems,
  discardPlanItemsSnapshot,
  failedPlanItemsChange,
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
  /** Which service the songs are for, when the plan holds several in one order. */
  readonly timeId: string | null;
}

export interface SongToAdd {
  readonly song: SongCatalogEntry;
  /** The song as an earlier set had it, to repeat its key; null for the one it was last used in. */
  readonly earlier: SungItem | null;
  readonly optimisticItemId: string;
}

interface FailedSong {
  readonly song: SongCatalogEntry;
  readonly error: Error;
}

const changeOf = (songIds: readonly string[]) =>
  ({ kind: "item", songIds, filesChanged: true }) as const;

const names = new Intl.ListFormat("en-US", { type: "conjunction" });

const quoted = (songs: readonly { readonly title: string }[]) =>
  names.format(songs.map(({ title }) => `“${title}”`));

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

const dropItems = (
  queryClient: QueryClient,
  { serviceTypeId, planId }: SetAddress,
  itemIds: ReadonlySet<string>
) => {
  changePlanItems(
    queryClient,
    queryKeys.planItems(serviceTypeId, planId),
    (current) => current?.filter(({ id }) => !itemIds.has(id))
  );
};

const optimisticItemOf = ({
  song,
  earlier,
  optimisticItemId,
}: SongToAdd): PlanItem => {
  // Placing it gives it its number.
  const item = createOptimisticSongPlanItem(optimisticItemId, song, 0);
  return earlier === null
    ? item
    : {
        ...item,
        title: earlier.title,
        arrangement: earlier.arrangement,
        key: earlier.key,
        length: earlier.length,
      };
};

/** Whether the item was removed. */
const deleteItem = async (set: SetAddress, itemId: string) => {
  try {
    await productClient.run((api) =>
      api.planItems.delete({
        params: {
          itemId,
          serviceTypeId: set.serviceTypeId,
          planId: set.planId,
        },
      })
    );
    return true;
  } catch {
    return false;
  }
};

/** Saves one song already shown in the set; if it can't be, it leaves the set. */
const saveSong = async (
  queryClient: QueryClient,
  set: SetAddress,
  { song, earlier, optimisticItemId }: SongToAdd
): Promise<PlanItem | FailedSong> => {
  try {
    const payload =
      (earlier === null ? null : songItemAgain(earlier)) ??
      newSongItem(
        song,
        await songOptionsOf(queryClient, song.id, set.serviceTypeId)
      );
    const created = await productClient.run((api) =>
      api.planItems.create({
        params: { serviceTypeId: set.serviceTypeId, planId: set.planId },
        payload,
      })
    );
    const { item } = await confirmPlanItemCreation({
      queryClient,
      queryKey: queryKeys.planItems(set.serviceTypeId, set.planId),
      item: created,
      optimisticItemId,
      // They are moved together once all are saved.
      place: async () => {
        await Promise.resolve();
      },
    });
    return item;
  } catch (error) {
    dropItems(queryClient, set, new Set([optimisticItemId]));
    return {
      song,
      error: error instanceof Error ? error : new Error(String(error)),
    };
  }
};

/** Takes back songs just added. */
const removeAdded = async (
  queryClient: QueryClient,
  set: SetAddress,
  added: readonly PlanItem[]
) => {
  const queryKey = queryKeys.planItems(set.serviceTypeId, set.planId);
  await queryClient.cancelQueries({ queryKey });
  dropItems(queryClient, set, new Set(added.map(({ id }) => id)));
  const kept: PlanItem[] = [];
  for (const item of added) {
    // oxlint-disable-next-line no-await-in-loop, react-doctor/async-await-in-loop -- one write at a time stays inside Planning Center's rate limit
    if (!(await deleteItem(set, item.id))) {
      kept.push(item);
      changePlanItems(queryClient, queryKey, (current = []) =>
        insertPlanItem(current, item)
      );
    }
  }
  if (kept.length > 0) {
    toast.error(`Couldn’t remove ${quoted(kept)}.`);
  }
  settlePlanItemsQuery(
    queryClient,
    queryKey,
    changeOf(added.flatMap(({ song }) => (song === null ? [] : [song.id])))
  );
};

const announce = (
  dateLabel: string,
  added: readonly PlanItem[],
  failed: readonly FailedSong[],
  isPlaced: boolean,
  onUndo: () => void
) => {
  const [first] = added;
  if (first !== undefined) {
    toast(
      `Added ${added.length === 1 ? quoted([first]) : `${added.length} songs`} to ${dateLabel}`,
      { duration: UNDO_MS, action: { label: "Undo", onClick: onUndo } }
    );
  }
  if (!isPlaced) {
    toast.error(
      `${quoted(added)} couldn’t be moved up to the other songs. Look at the end of the plan.`
    );
  }
  const [failure] = failed;
  if (failure !== undefined) {
    const message = `Couldn’t add ${quoted(failed.map(({ song }) => song))}.`;
    // Of several songs, which ones are missing matters more than why.
    toast.error(
      added.length + failed.length === 1
        ? failureMessage(failure.error, message)
        : message
    );
  }
};

const addSongsMutation = (
  queryClient: QueryClient,
  set: SetAddress,
  dateLabel: string
) => {
  const { serviceTypeId, planId, timeId } = set;
  const queryKey = queryKeys.planItems(serviceTypeId, planId);
  return mutationOptions<
    { added: PlanItem[]; failed: FailedSong[]; isPlaced: boolean },
    Error,
    readonly SongToAdd[],
    { snapshot: PlanItemsOptimisticSnapshot }
  >({
    mutationKey: queryKey,
    scope: { id: `plan-items:${JSON.stringify([serviceTypeId, planId])}` },
    onMutate: async (songs) => {
      await queryClient.cancelQueries({ queryKey });
      return {
        snapshot: applyPlanItemsOptimisticUpdate(
          queryClient,
          queryKey,
          (current) =>
            withSongsPlaced(current, songs.map(optimisticItemOf), {
              times:
                queryClient.getQueryData<PlanTime[]>(
                  queryKeys.planTimes(serviceTypeId, planId)
                ) ?? [],
              timeId,
            })
        ),
      };
    },
    mutationFn: async (songs) => {
      const added: PlanItem[] = [];
      const failed: FailedSong[] = [];
      for (const song of songs) {
        // oxlint-disable-next-line no-await-in-loop, react-doctor/async-await-in-loop -- saved in order, so they land in order
        const saved = await saveSong(queryClient, set, song);
        if ("error" in saved) {
          failed.push(saved);
        } else {
          added.push(saved);
        }
      }
      return {
        added,
        failed,
        isPlaced: await placeAddedSongs(queryClient, set, added, timeId),
      };
    },
    onSuccess: ({ added, failed, isPlaced }) => {
      announce(dateLabel, added, failed, isPlaced, () => {
        void removeAdded(queryClient, set, added);
      });
    },
    onSettled: (result, _error, _songs, context) => {
      discardPlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      // A song that failed without a clear refusal may still have been added.
      const unsure = (result?.failed ?? []).filter(
        ({ song, error }) =>
          failedPlanItemsChange(error, changeOf([song.id])).kind !== "rejected"
      );
      const songIds = [
        ...(result?.added ?? []).flatMap(({ song }) =>
          song === null ? [] : [song.id]
        ),
        ...unsure.map(({ song }) => song.id),
      ];
      settlePlanItemsQuery(
        queryClient,
        queryKey,
        songIds.length === 0 ? { kind: "rejected" } : changeOf(songIds)
      );
    },
  });
};

/**
 * Adds songs to one set after those it has, shown there at once. They are saved one after
 * another, so they land in the order given, and one that fails leaves the others in place.
 */
export const useAddSongsToSet = (set: SetAddress, dateLabel: string) =>
  useMutation(addSongsMutation(useQueryClient(), set, dateLabel));

/** The same, from something that closes as it is chosen, such as a search result. */
export const addSongsToSet = (
  queryClient: QueryClient,
  set: SetAddress,
  dateLabel: string,
  songs: readonly SongToAdd[]
): void => {
  void queryClient
    .getMutationCache()
    .build(queryClient, addSongsMutation(queryClient, set, dateLabel))
    .execute(songs);
};
