import { failureMessage } from "@pcobooster/client/product-client";
import {
  createOptimisticSongPlanItem,
  insertPlanItem,
} from "@pcobooster/planning-center-models/plan-item-order";
import type { SungItem } from "@pcobooster/planning-center-models/recent-sets";
import { optionsInKey } from "@pcobooster/planning-center-models/song-list-text";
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
import { movedSongItem, newSongItem, songItemAgain } from "@/lib/new-song-item";
import { placeAddedSongs } from "@/lib/place-added-songs";
import type { SongMove } from "@/lib/plan-history";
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
  /** The row to add them after, when one is picked. */
  readonly afterItemId?: string | null;
}

export interface SongToAdd {
  readonly song: SongCatalogEntry;
  /** The song as an earlier set had it, to repeat its key; null for the one it was last used in. */
  readonly earlier: SungItem | null;
  readonly optimisticItemId: string;
  /** The key asked for, such as `Bb`; without it, or where the song lacks it, the one last used. */
  readonly inKey?: string | null;
  /** `earlier` is leaving its plan for this one, so its details and team notes come too. */
  readonly isMove?: boolean;
}

/** A song from a written list, in the key written beside it. */
export interface ListedSong {
  readonly song: SongCatalogEntry;
  readonly inKey: string | null;
}

export const songFromList = ({ song, inKey }: ListedSong): SongToAdd => ({
  song,
  inKey,
  earlier: null,
  optimisticItemId: `optimistic-song-${song.id}-${crypto.randomUUID()}`,
});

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

/** Puts a moved song's team notes on it; without all of them the copy is taken back. */
const bringNotes = async (
  set: SetAddress,
  itemId: string,
  { notes = [] }: SungItem
) => {
  const written = notes.filter(({ content }) => content.trim() !== "");
  if (written.length === 0) {
    return;
  }
  const params = { serviceTypeId: set.serviceTypeId, planId: set.planId };
  try {
    const categories = await productClient.run((api) =>
      api.planItems.noteCategories({
        params: { serviceTypeId: set.serviceTypeId },
      })
    );
    for (const { category, content } of written) {
      const found = categories.find(({ name }) => name === category);
      if (found === undefined) {
        throw new Error(`No note category is named ${category}.`);
      }
      // oxlint-disable-next-line no-await-in-loop, react-doctor/async-await-in-loop -- one write at a time stays inside Planning Center's rate limit
      await productClient.run((api) =>
        api.planItems.setNote({
          params: { ...params, itemId, categoryId: found.id },
          payload: { content },
        })
      );
    }
  } catch (error) {
    await deleteItem(set, itemId);
    throw error;
  }
};

const payloadFor = async (
  queryClient: QueryClient,
  serviceTypeId: string,
  { song, earlier, inKey = null, isMove = false }: SongToAdd
) => {
  if (earlier !== null && isMove) {
    return movedSongItem(earlier);
  }
  const again = earlier === null ? null : songItemAgain(earlier);
  if (again !== null) {
    return again;
  }
  const options = await songOptionsOf(queryClient, song.id, serviceTypeId);
  return newSongItem(
    song,
    (options === null || inKey === null
      ? null
      : optionsInKey(options, inKey)) ?? options
  );
};

/** Saves one song already shown in the set; if it can't be, it leaves the set. */
const saveSong = async (
  queryClient: QueryClient,
  set: SetAddress,
  songToAdd: SongToAdd
): Promise<PlanItem | FailedSong> => {
  const { song, earlier, optimisticItemId, isMove = false } = songToAdd;
  try {
    const payload = await payloadFor(queryClient, set.serviceTypeId, songToAdd);
    const created = await productClient.run((api) =>
      api.planItems.create({
        params: { serviceTypeId: set.serviceTypeId, planId: set.planId },
        payload,
      })
    );
    if (earlier !== null && isMove) {
      await bringNotes(set, created.id, earlier);
    }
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

interface AddedSongs {
  readonly added: readonly PlanItem[];
  readonly failed: readonly FailedSong[];
  readonly isPlaced: boolean;
}

const announcePlace = ({ added, isPlaced }: AddedSongs) => {
  if (!isPlaced) {
    toast.error(
      `${quoted(added)} couldn’t be moved up to the other songs. Look at the end of the plan.`
    );
  }
};

const announce = (
  dateLabel: string,
  result: AddedSongs,
  onUndo: () => void
) => {
  const { added, failed } = result;
  const [first] = added;
  if (first !== undefined) {
    toast(
      `Added ${added.length === 1 ? quoted([first]) : `${added.length} songs`} to ${dateLabel}`,
      { duration: UNDO_MS, action: { label: "Undo", onClick: onUndo } }
    );
  }
  announcePlace(result);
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
  onSaved: (result: AddedSongs) => void
) => {
  const { serviceTypeId, planId, timeId, afterItemId } = set;
  const queryKey = queryKeys.planItems(serviceTypeId, planId);
  return mutationOptions<
    AddedSongs,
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
              afterItemId,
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
        isPlaced: await placeAddedSongs(queryClient, set, added, {
          timeId,
          afterItemId,
        }),
      };
    },
    onSuccess: onSaved,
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

const addSongsAnnounced = (
  queryClient: QueryClient,
  set: SetAddress,
  dateLabel: string,
  onAdded?: (items: readonly PlanItem[]) => void
) =>
  addSongsMutation(queryClient, set, (result) => {
    onAdded?.(result.added);
    announce(dateLabel, result, () => {
      void removeAdded(queryClient, set, result.added);
    });
  });

/**
 * Adds songs to one set after those it has, shown there at once. They are saved one after
 * another, so they land in the order given, and one that fails leaves the others in place.
 */
export const useAddSongsToSet = (set: SetAddress, dateLabel: string) =>
  useMutation(addSongsAnnounced(useQueryClient(), set, dateLabel));

/** The same, from something that closes as it is chosen, such as a search result. */
export const addSongsToSet = (
  queryClient: QueryClient,
  set: SetAddress,
  dateLabel: string,
  songs: readonly SongToAdd[],
  onAdded?: (items: readonly PlanItem[]) => void
): void => {
  void queryClient
    .getMutationCache()
    .build(queryClient, addSongsAnnounced(queryClient, set, dateLabel, onAdded))
    .execute(songs);
};

export interface StartedMove {
  /** Whether the song reached the other plan, so it may leave this one. */
  readonly saved: Promise<boolean>;
  /** Takes the song off the other plan again. */
  readonly takeBack: () => void;
}

/** Puts a song on another plan as it is on this one. Taking it off this one is the caller's. */
export const moveSongToSet = (
  queryClient: QueryClient,
  to: SongMove,
  item: SungItem
): StartedMove => {
  const save = async (): Promise<readonly PlanItem[]> => {
    try {
      const { added, failed } = await queryClient
        .getMutationCache()
        .build(queryClient, addSongsMutation(queryClient, to, announcePlace))
        .execute([
          {
            song: { ...item.song, hidden: false },
            earlier: item,
            optimisticItemId: `optimistic-song-${item.song.id}-${crypto.randomUUID()}`,
            isMove: true,
          },
        ]);
      const [failure] = failed;
      if (failure !== undefined) {
        throw failure.error;
      }
      return added;
    } catch (error) {
      toast.error(
        failureMessage(
          error instanceof Error ? error : new Error(String(error)),
          `Couldn’t move ${quoted([item])} to ${to.dateLabel}.`
        )
      );
      return [];
    }
  };
  const saving = save();
  return {
    saved: (async () => {
      const added = await saving;
      return added.length > 0;
    })(),
    takeBack: () => {
      void (async () => {
        const added = await saving;
        if (added.length > 0) {
          await removeAdded(queryClient, to, added);
        }
      })();
    },
  };
};
