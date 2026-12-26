import { failureMessage } from "@pcobooster/client/product-client";
import { isQueryFresh, speculativeQuery } from "@pcobooster/client/query";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import {
  invertPlanItemEdit,
  planItemEditField,
  reapplyPlanItemEdit,
} from "@pcobooster/planning-center-models/plan-item-edit";
import type { PlanItemEdit } from "@pcobooster/planning-center-models/plan-item-edit";
import {
  applyPlanItemDraft,
  createOptimisticBasicPlanItem,
  createOptimisticSongPlanItem,
  insertPlanItem,
  nextPlanItemSequence,
  planItemDraftChangesItem,
  planItemsHaveSameOrder,
  replacePlanItem,
  returnPlanItem,
} from "@pcobooster/planning-center-models/plan-item-order";
import type { PlanInsertion } from "@pcobooster/planning-center-models/plan-item-order";
import { shiftPlanRows } from "@pcobooster/planning-center-models/plan-sections";
import {
  plannedSongOf,
  suggestedPlannedSong,
} from "@pcobooster/planning-center-models/planned-song";
import type { PlannedSong } from "@pcobooster/planning-center-models/planned-song";
import { playedSequence } from "@pcobooster/planning-center-models/practice";
import type {
  PlanItem,
  SongCatalogEntry,
  SongOptionSet,
} from "@pcobooster/planning-center-models/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { UseMutationOptions } from "@tanstack/react-query";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { toast } from "sonner";

import {
  addSongsToSet,
  moveSongToSet,
  songFromList,
} from "@/hooks/use-add-songs-to-set";
import type { ListedSong, StartedMove } from "@/hooks/use-add-songs-to-set";
import { useDuplicatePlanRows } from "@/hooks/use-duplicate-plan-rows";
import { useIntentPrefetch } from "@/hooks/use-intent-prefetch";
import { usePrefetchPlanFiles } from "@/hooks/use-plan-files";
import { usePlanItems } from "@/hooks/use-plan-items";
import { useSeenSongs } from "@/hooks/use-seen-songs";
import { useSetItemLeader } from "@/hooks/use-set-item-leader";
import type { SetLeaderInput } from "@/hooks/use-set-item-leader";
import { useSetItemNote } from "@/hooks/use-set-item-note";
import type { SetNoteInput } from "@/hooks/use-set-item-note";
import { useSetItemOrder } from "@/hooks/use-set-item-order";
import type { SetOrderInput } from "@/hooks/use-set-item-order";
import { createSongOptionsQueryOptions } from "@/hooks/use-song-options";
import {
  dismissFailedSave,
  retryMutation,
  showFailedSave,
} from "@/lib/failed-save-toast";
import { isWaiting } from "@/lib/is-waiting";
import { newSongItem } from "@/lib/new-song-item";
import { savedPlanItems } from "@/lib/plan-cache";
import { createPlanHistory, noteContent, stepOf } from "@/lib/plan-history";
import type {
  HistoryDirection,
  PlanChange,
  SongMove,
} from "@/lib/plan-history";
import { confirmPlanItemCreation } from "@/lib/plan-item-creation";
import type { ConfirmedPlanItemCreation } from "@/lib/plan-item-creation";
import {
  applyPlanItemsOptimisticUpdate,
  attemptedPlanItemChange,
  changedPlanItem,
  changePlanItems,
  collectPlanSongOptionPrefetchIds,
  discardPlanItemsSnapshot,
  failedPlanItemsChange,
  restorePlanItemsSnapshot,
  settlePlanItemsQuery,
} from "@/lib/plan-items-query-state";
import type {
  PlanItemsChange,
  PlanItemsOptimisticSnapshot,
} from "@/lib/plan-items-query-state";
import { queryKeys } from "@/lib/query-keys";
import { requestScheduler } from "@/lib/request-priority";
import { savePlanItemEdit, savePlannedSong } from "@/lib/save-plan-item-edit";
import { forgetOwnRemoval, rememberOwnRemoval } from "@/lib/seen-songs";
import { productClient } from "@/product-client";

export type AddedPlanItemKind = "song" | "header" | "item";

/** Neighboring rows, by the first and the last. */
export interface RowRange {
  readonly firstId: string;
  readonly lastId: string;
}

interface UsePlanTabControllerArgs {
  serviceTypeId: string | null;
  planId: string | null;
  /**
   * Called with a new row's id so the builder can select it: first the optimistic id,
   * then Planning Center's once the item exists, with the optimistic id it replaces.
   */
  onItemAdded?: (
    itemId: string,
    kind: AddedPlanItemKind,
    replacedItemId?: string
  ) => void;
  /** Called the same way with the first and last of the copies just made. */
  onRowsCopied?: (copies: RowRange, replaced?: RowRange) => void;
}

const rangeOf = (ids: readonly string[]): RowRange | null => {
  const [firstId] = ids;
  const lastId = ids.at(-1);
  return firstId === undefined || lastId === undefined
    ? null
    : { firstId, lastId };
};

const EMPTY_PLAN_ITEMS: PlanItem[] = [];
/** How long a removed item can be restored before the delete reaches Planning Center. */
export const DELETE_UNDO_WINDOW_MS = 8000;

interface PendingDelete {
  item: PlanItem;
  timer: ReturnType<typeof setTimeout>;
  toastId: string | number;
  /** Set when the item is on its way to another plan rather than being deleted. */
  move: StartedMove | null;
}

export const isOptimisticItemId = (itemId: string) =>
  itemId.startsWith("optimistic-");

const removalMessage = (
  { title }: PlanItem,
  along: number,
  to: SongMove | undefined
): string => {
  const name = `“${title || "Untitled item"}”`;
  if (to !== undefined) {
    return `Moved ${name} to ${to.dateLabel}`;
  }
  return along === 0
    ? `Removed ${name}`
    : `Removed ${name} and ${along} ${along === 1 ? "row" : "rows"}`;
};

export const usePlanTabController = ({
  serviceTypeId,
  planId,
  onItemAdded,
  onRowsCopied,
}: UsePlanTabControllerArgs) => {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.planItems(serviceTypeId, planId);
  const planItemsQuery = usePlanItems(serviceTypeId, planId);
  // Ahead of the songs' options: one or two requests serve every item's files.
  usePrefetchPlanFiles(serviceTypeId, planId);
  const { data: itemsData } = planItemsQuery;
  const isLoading = isWaiting(planItemsQuery);
  // Compared before anything is hidden here: a removal the person can still undo isn't news.
  const seenSongs = useSeenSongs(serviceTypeId, planId);
  const planScope = JSON.stringify([serviceTypeId, planId]);
  // Writes to one plan run one after another, so quick keyboard edits land in order.
  const mutationScope = { id: `plan-items:${planScope}` };
  const history = useMemo(() => createPlanHistory(), []);
  const canUndo = useSyncExternalStore(
    history.subscribe,
    history.canUndo,
    history.canUndo
  );
  const { mutateAsync: writeNote } = useSetItemNote(serviceTypeId, planId);
  const { mutateAsync: writeOrder } = useSetItemOrder(serviceTypeId, planId);
  const { mutateAsync: writeLeader } = useSetItemLeader(serviceTypeId, planId);
  const pendingDeletes = useRef(new Map<string, PendingDelete>());
  const [pendingDeleteIds, setPendingDeleteIds] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  // A reorder shows in the render that ends the drag, not a tick later when the cache
  // notifies, so dropped rows never flash back to their old places. It holds only until
  // the cache changes from the list it was chosen on.
  const [chosenOrder, setChosenOrder] = useState<{
    from: PlanItem[] | undefined;
    items: PlanItem[];
  } | null>(null);
  if (chosenOrder !== null && chosenOrder.from !== itemsData) {
    setChosenOrder(null);
  }
  const shownData =
    chosenOrder !== null && chosenOrder.from === itemsData
      ? chosenOrder.items
      : (itemsData ?? EMPTY_PLAN_ITEMS);
  // A refetch can bring back an item whose delete is still waiting out its undo window.
  const items =
    pendingDeleteIds.size === 0
      ? shownData
      : shownData.filter((item) => !pendingDeleteIds.has(item.id));
  // The phone song picker belongs to one plan, so stepping to another plan closes it.
  const [pickerScope, setPickerScope] = useState<string | null>(null);
  const songPickerOpen = pickerScope === planScope;
  const setSongPickerOpen = (open: boolean) => {
    setPickerScope(open ? planScope : null);
  };
  const [pendingItemId, setPendingItemId] = useState<string | null>(null);
  const [pendingSongId, setPendingSongId] = useState<string | null>(null);

  const prefetchSongOptions = useCallback(
    async (songId: string) => {
      if (!isNonEmptyString(serviceTypeId)) {
        return;
      }
      try {
        await queryClient.query(
          speculativeQuery(createSongOptionsQueryOptions(songId, serviceTypeId))
        );
      } catch {
        // Interactive song queries surface failures; prefetching is best effort.
      }
    },
    [queryClient, serviceTypeId]
  );

  // The plan's songs' keys and arrangements (about 3 Planning Center requests each) load
  // one song at a time in the speculative lane, after the run sheet itself.
  useEffect(() => {
    const songIds = isNonEmptyString(serviceTypeId)
      ? collectPlanSongOptionPrefetchIds(items)
      : [];
    const leave = new AbortController();
    for (const songId of songIds) {
      void requestScheduler.runSpeculative(async () => {
        await prefetchSongOptions(songId);
      }, leave.signal);
    }
    return () => {
      leave.abort();
    };
  }, [items, prefetchSongOptions, serviceTypeId]);

  const settlePlanItems = (change: PlanItemsChange, error: Error | null) => {
    settlePlanItemsQuery(
      queryClient,
      queryKey,
      error === null ? change : failedPlanItemsChange(error, change)
    );
  };

  const itemSongId = useCallback(
    (itemId: string) =>
      items.find((candidate) => candidate.id === itemId)?.song?.id ?? null,
    [items]
  );
  const { getIntentProps: getItemIntentProps } = useIntentPrefetch<string>({
    keyOf: (itemId) => itemId,
    isFresh: (itemId) => {
      const songId = itemSongId(itemId);
      if (songId === null || !isNonEmptyString(serviceTypeId)) {
        return true;
      }
      const options = createSongOptionsQueryOptions(songId, serviceTypeId);
      return isQueryFresh(queryClient, options.queryKey, options.staleTime);
    },
    prefetch: async (itemId) => {
      const songId = itemSongId(itemId);
      if (songId !== null) {
        await prefetchSongOptions(songId);
      }
    },
  });

  /**
   * Planning Center appends new items, so an item inserted mid-plan is moved into place
   * with a reorder that uses the cache's order, where the optimistic row already sits.
   */
  const placeCreatedItem = async (
    created: PlanItem,
    optimisticItemId: string,
    insertion: PlanInsertion | undefined
  ) => {
    if (
      insertion === undefined ||
      !isNonEmptyString(serviceTypeId) ||
      !isNonEmptyString(planId)
    ) {
      return;
    }
    const sequence: string[] = [];
    for (const item of queryClient.getQueryData<PlanItem[]>(queryKey) ?? []) {
      const itemId = item.id === optimisticItemId ? created.id : item.id;
      if (!isOptimisticItemId(itemId)) {
        sequence.push(itemId);
      }
    }
    if (sequence.at(-1) === created.id) {
      return;
    }
    await productClient.run((api) =>
      api.planItems.reorder({
        params: { serviceTypeId, planId },
        payload: { sequence },
      })
    );
  };

  const createItemMutation = useMutation<
    ConfirmedPlanItemCreation,
    Error,
    {
      kind: "header" | "item";
      insertion?: PlanInsertion;
      optimisticItemId: string;
    },
    { snapshot: PlanItemsOptimisticSnapshot | undefined }
  >({
    mutationKey: queryKey,
    scope: mutationScope,
    mutationFn: async ({ kind, insertion, optimisticItemId }) => {
      if (!isNonEmptyString(serviceTypeId) || !isNonEmptyString(planId)) {
        throw new Error("A service type and plan must be selected.");
      }

      const created = await productClient.run((api) =>
        api.planItems.create({
          params: { serviceTypeId, planId },
          payload: {
            itemType: kind,
            title: kind === "header" ? "New Header" : "New Item",
          },
        })
      );
      return await confirmPlanItemCreation({
        queryClient,
        queryKey,
        item: created,
        optimisticItemId,
        insertion,
        place: async () => {
          await placeCreatedItem(created, optimisticItemId, insertion);
        },
      });
    },
    onMutate: async ({ kind, insertion, optimisticItemId }) => {
      await queryClient.cancelQueries({ queryKey });
      setPendingItemId(optimisticItemId);
      onItemAdded?.(optimisticItemId, kind);

      return {
        snapshot: applyPlanItemsOptimisticUpdate(
          queryClient,
          queryKey,
          (current) =>
            insertPlanItem(
              current,
              createOptimisticBasicPlanItem(
                optimisticItemId,
                kind,
                nextPlanItemSequence(current)
              ),
              insertion
            )
        ),
      };
    },
    onSuccess: ({ item, placementFailed }, { kind, optimisticItemId }) => {
      history.record({ kind: "remove", itemId: item.id });
      onItemAdded?.(item.id, kind, optimisticItemId);
      if (placementFailed) {
        toast.error(
          "Item was added, but could not be moved. Try moving it again."
        );
      }
    },
    onError: (error, _kind, context) => {
      restorePlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      toast.error(failureMessage(error, "Couldn’t add that."));
    },
    onSettled: (_result, _error, _input, context) => {
      discardPlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      setPendingItemId(null);
      settlePlanItems({ kind: "order" }, _error);
    },
  });

  const addSongMutation = useMutation<
    ConfirmedPlanItemCreation,
    Error,
    {
      song: SongCatalogEntry;
      insertion?: PlanInsertion;
      optimisticItemId: string;
    },
    { snapshot: PlanItemsOptimisticSnapshot | undefined }
  >({
    mutationKey: queryKey,
    scope: mutationScope,
    mutationFn: async ({ song, insertion, optimisticItemId }) => {
      if (!isNonEmptyString(serviceTypeId) || !isNonEmptyString(planId)) {
        throw new Error("A service type and plan must be selected.");
      }

      const songOptionsQuery = createSongOptionsQueryOptions(
        song.id,
        serviceTypeId
      );
      const songOptions =
        queryClient.getQueryData<SongOptionSet | null>(
          songOptionsQuery.queryKey
        ) ?? null;

      const created = await productClient.run((api) =>
        api.planItems.create({
          params: { serviceTypeId, planId },
          payload: newSongItem(song, songOptions),
        })
      );
      return await confirmPlanItemCreation({
        queryClient,
        queryKey,
        item: created,
        optimisticItemId,
        insertion,
        place: async () => {
          await placeCreatedItem(created, optimisticItemId, insertion);
        },
      });
    },
    onMutate: async ({ song, insertion, optimisticItemId }) => {
      await queryClient.cancelQueries({ queryKey });

      setPendingSongId(song.id);
      setPendingItemId(optimisticItemId);
      onItemAdded?.(optimisticItemId, "song");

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
              ),
              insertion
            )
        ),
      };
    },
    onSuccess: ({ item, placementFailed }, { optimisticItemId }) => {
      history.record({ kind: "remove", itemId: item.id });
      onItemAdded?.(item.id, "song", optimisticItemId);
      if (placementFailed) {
        toast.error(
          "Song was added, but could not be moved. Try moving it again."
        );
      }
    },
    onError: (error, _song, context) => {
      restorePlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      toast.error(failureMessage(error, "Couldn’t add the song."));
    },
    onSettled: (_result, _error, _input, context) => {
      discardPlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      setPendingSongId(null);
      setPendingItemId(null);
      settlePlanItems(
        { kind: "item", songIds: [_input.song.id], filesChanged: true },
        _error
      );
    },
  });

  const { mutateAsync: copyRows } = useDuplicatePlanRows(
    serviceTypeId,
    planId,
    (saved, rows) => {
      const [first, ...along] = saved;
      const copies = rangeOf(saved.map(({ id }) => id));
      if (first === undefined || copies === null) {
        return;
      }
      history.record({
        kind: "remove",
        itemId: first.id,
        ...(along.length === 0
          ? undefined
          : { removedWith: along.map(({ id }) => id) }),
      });
      const replaced = rangeOf(
        rows.map(({ optimisticItemId }) => optimisticItemId)
      );
      onRowsCopied?.(copies, replaced ?? undefined);
    }
  );

  const cachedItems = (): readonly PlanItem[] =>
    queryClient.getQueryData<PlanItem[]>(queryKey) ?? [];

  const deleteItemMutation = useMutation<undefined, Error, PlanItem>({
    mutationKey: queryKey,
    scope: mutationScope,
    mutationFn: async (item) => {
      if (!isNonEmptyString(serviceTypeId) || !isNonEmptyString(planId)) {
        throw new Error("A service type and plan must be selected.");
      }

      await productClient.run((api) =>
        api.planItems.delete({
          params: { itemId: item.id, serviceTypeId, planId },
        })
      );
    },
    onMutate: (item) => {
      // A tab closed before the delete answers must not reopen on the plan as it was, nor
      // report this person's own removal to them as news.
      savedPlanItems.clear();
      if (isNonEmptyString(planId)) {
        rememberOwnRemoval(planId, cachedItems(), item.id);
      }
    },
    onSuccess: async (_result, item) => {
      // Drop it from the cache before it stops being hidden, or it shows again until
      // the delayed refetch lands; a read already in flight could still hold it.
      await queryClient.cancelQueries({ queryKey });
      changePlanItems(queryClient, queryKey, (current) =>
        current?.filter((candidate) => candidate.id !== item.id)
      );
    },
    onError: (error, item) => {
      if (isNonEmptyString(planId)) {
        forgetOwnRemoval(planId, cachedItems(), item.id);
      }
      toast.error(failureMessage(error, "Couldn’t remove that."));
    },
    onSettled: (_result, _error, item) => {
      setPendingDeleteIds((current) => {
        const next = new Set(current);
        next.delete(item.id);
        return next;
      });
      settlePlanItems(
        {
          kind: "item",
          songIds: item.song ? [item.song.id] : [],
          filesChanged: true,
        },
        _error
      );
    },
  });

  const showItem = (itemId: string) => {
    setPendingDeleteIds((current) => {
      const next = new Set(current);
      next.delete(itemId);
      return next;
    });
  };

  const commitDelete = async (itemId: string) => {
    const pending = pendingDeletes.current.get(itemId);
    if (pending === undefined) {
      return;
    }
    clearTimeout(pending.timer);
    pendingDeletes.current.delete(itemId);
    toast.dismiss(pending.toastId);
    history.endRestore(itemId);
    if (pending.move !== null && !(await pending.move.saved)) {
      showItem(itemId);
      return;
    }
    await deleteItemMutation.mutateAsync(pending.item);
  };

  /** Sends every delete still in its undo window, so later writes see the plan as shown. */
  const commitPendingDeletes = async () => {
    await Promise.all(
      [...pendingDeletes.current.keys()].map(async (itemId) => {
        await commitDelete(itemId);
      })
    );
  };

  /** Brings a removed item back while its delete is still waiting. */
  const restoreItem = (itemId: string) => {
    const pending = pendingDeletes.current.get(itemId);
    if (pending === undefined) {
      return;
    }
    clearTimeout(pending.timer);
    pendingDeletes.current.delete(itemId);
    toast.dismiss(pending.toastId);
    pending.move?.takeBack();
    showItem(itemId);
  };

  /**
   * Hides the item, and any rows it takes along, now and deletes them once the undo window
   * passes. With `to`, its song is put on that plan first, and stays here if it can't be.
   */
  const hideItem = (
    item: PlanItem,
    { to, along = [] }: { to?: SongMove; along?: readonly PlanItem[] } = {}
  ) => {
    const { song } = item;
    const rows = [item, ...along];
    const move =
      to === undefined || song === null
        ? null
        : moveSongToSet(queryClient, to, { ...item, song });
    const bringBack = () => {
      history.forgetRestore(item.id);
      for (const { id } of rows) {
        restoreItem(id);
      }
    };
    setPendingDeleteIds(
      (current) => new Set([...current, ...rows.map(({ id }) => id)])
    );
    const toastId = toast(removalMessage(item, along.length, to), {
      duration: DELETE_UNDO_WINDOW_MS,
      action: { label: "Undo", onClick: bringBack },
    });
    for (const row of rows) {
      pendingDeletes.current.set(row.id, {
        item: row,
        toastId,
        move,
        timer: setTimeout(() => {
          void commitDelete(row.id);
        }, DELETE_UNDO_WINDOW_MS),
      });
    }
    if (move !== null) {
      void (async () => {
        if (!(await move.saved)) {
          bringBack();
        }
      })();
    }
  };

  /** The rows still on the plan, without any whose save hasn't answered. */
  const savedRows = (itemIds: readonly string[]) => {
    const wanted = new Set(itemIds);
    return items.filter(({ id }) => wanted.has(id) && !isOptimisticItemId(id));
  };

  /** Takes an item off, and with a header the rows named, as one change. */
  const removeItem = (itemId: string, removedWith: readonly string[] = []) => {
    const [item] = savedRows([itemId]);
    if (item === undefined) {
      return;
    }
    hideItem(item, { along: savedRows(removedWith) });
    history.record({
      kind: "restore",
      itemId,
      ...(removedWith.length === 0 ? undefined : { removedWith }),
    });
  };

  /** Puts a second one under a row, or under its section for a header with the rows named. */
  const duplicateItem = async (itemId: string, along: readonly string[]) => {
    const rows = savedRows([itemId, ...along]).map((item) => ({
      item,
      optimisticItemId: `optimistic-copy-${crypto.randomUUID()}`,
    }));
    const [first] = rows;
    const last = rows.at(-1);
    if (first?.item.id !== itemId || last === undefined) {
      return;
    }
    await commitPendingDeletes();
    onRowsCopied?.({
      firstId: first.optimisticItemId,
      lastId: last.optimisticItemId,
    });
    await copyRows({ rows, afterItemId: last.item.id });
  };

  /** Takes a song to another plan, with its key, arrangement, details and team notes. */
  const moveSong = (itemId: string, to: SongMove) => {
    const item = items.find((candidate) => candidate.id === itemId);
    if (item === undefined || isOptimisticItemId(itemId)) {
      return;
    }
    hideItem(item, { to });
    history.record({ kind: "restore", itemId, to });
  };

  // Closing the tab, or leaving the app on a phone, can end the page before the timer does.
  const commitBeforePageEnds = useEffectEvent(async () => {
    try {
      await commitPendingDeletes();
    } catch {
      // Already reported by the mutation's error toast.
    }
  });
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        void commitBeforePageEnds();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  // Leaving the plan sends the deletes the user already chose; undo ends with the page.
  useEffect(() => {
    const deletes = pendingDeletes.current;
    const itemsKey = queryKeys.planItems(serviceTypeId, planId);
    return () => {
      if (deletes.size > 0) {
        // The plan's other views read the same items, so they lose the removed ones too.
        savedPlanItems.clear();
        changePlanItems(queryClient, itemsKey, (current) =>
          current?.filter((item) => !deletes.has(item.id))
        );
      }
      for (const { item, timer, toastId, move } of deletes.values()) {
        clearTimeout(timer);
        toast.dismiss(toastId);
        if (isNonEmptyString(serviceTypeId) && isNonEmptyString(planId)) {
          void (async () => {
            if (move !== null && !(await move.saved)) {
              void queryClient.invalidateQueries({ queryKey: itemsKey });
              return;
            }
            try {
              await productClient.run((api) =>
                api.planItems.delete({
                  params: { itemId: item.id, serviceTypeId, planId },
                })
              );
            } catch {
              toast.error(`Couldn’t remove “${item.title}”.`);
              void queryClient.invalidateQueries({ queryKey: itemsKey });
            }
          })();
        }
      }
      deletes.clear();
      history.clear();
    };
  }, [history, planId, queryClient, serviceTypeId]);

  const reorderItemsMutation = useMutation<
    undefined,
    Error,
    PlanItem[],
    { snapshot: PlanItemsOptimisticSnapshot | undefined }
  >({
    mutationKey: queryKey,
    scope: mutationScope,
    mutationFn: async (nextItems) => {
      if (!isNonEmptyString(serviceTypeId) || !isNonEmptyString(planId)) {
        throw new Error("A service type and plan must be selected.");
      }

      await productClient.run((api) =>
        api.planItems.reorder({
          params: { serviceTypeId, planId },
          payload: { sequence: nextItems.map((item) => item.id) },
        })
      );
    },
    onMutate: async (nextItems) => {
      setPendingItemId("reorder");
      await queryClient.cancelQueries({ queryKey });

      return {
        snapshot: applyPlanItemsOptimisticUpdate(
          queryClient,
          queryKey,
          () => nextItems
        ),
      };
    },
    onError: (error, _nextItems, context) => {
      setChosenOrder(null);
      restorePlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      toast.error(failureMessage(error, "Couldn’t move that."));
    },
    onSettled: (_result, _error, _input, context) => {
      discardPlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      setPendingItemId(null);
      settlePlanItems({ kind: "order" }, _error);
    },
  });

  /** Shows the new order now, then saves it. */
  const reorderTo = async (nextItems: PlanItem[]) => {
    setChosenOrder({ from: itemsData, items: nextItems });
    await commitPendingDeletes();
    await reorderItemsMutation.mutateAsync(nextItems);
  };

  const updateItemOptions: UseMutationOptions<
    PlanItem,
    Error,
    PlanItemEdit,
    { snapshot: PlanItemsOptimisticSnapshot | undefined }
  > = {
    mutationKey: queryKey,
    scope: mutationScope,
    mutationFn: async (edit) => {
      if (!isNonEmptyString(serviceTypeId) || !isNonEmptyString(planId)) {
        throw new Error("A service type and plan must be selected.");
      }
      return await savePlanItemEdit({ serviceTypeId, planId }, edit);
    },
    onMutate: async (edit) => {
      const { item, draft, length, optimisticArrangement, optimisticKey } =
        edit;
      dismissFailedSave(planItemEditField(edit));
      setPendingItemId(item.id);
      await queryClient.cancelQueries({ queryKey });

      return {
        snapshot: applyPlanItemsOptimisticUpdate(
          queryClient,
          queryKey,
          (current) =>
            replacePlanItem(
              current,
              applyPlanItemDraft(
                item,
                draft,
                length,
                optimisticArrangement,
                optimisticKey
              )
            )
        ),
      };
    },
    onError: (error, edit, context) => {
      restorePlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      showFailedSave({
        field: planItemEditField(edit),
        name: `“${edit.item.title || "Untitled item"}”`,
        error,
        onRetry: () => {
          const current = queryClient
            .getQueryData<PlanItem[]>(queryKey)
            ?.find((candidate) => candidate.id === edit.item.id);
          // Not through the hook, which may be on another plan by now.
          void retryMutation(
            queryClient,
            updateItemOptions,
            reapplyPlanItemEdit(edit, current ?? edit.item)
          );
        },
      });
    },
    onSuccess: (updatedItem) => {
      changePlanItems(queryClient, queryKey, (current = EMPTY_PLAN_ITEMS) =>
        replacePlanItem(current, updatedItem)
      );
    },
    onSettled: (_result, _error, _input, context) => {
      discardPlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      setPendingItemId(null);
      settlePlanItems(
        _result
          ? changedPlanItem(_input.item, _result)
          : attemptedPlanItemChange(_input.item, _input.draft),
        _error
      );
    },
  };
  const updateItemMutation = useMutation(updateItemOptions);

  const swapSongMutation = useMutation<
    PlanItem,
    Error,
    { item: PlanItem; to: PlannedSong },
    { snapshot: PlanItemsOptimisticSnapshot | undefined }
  >({
    mutationKey: queryKey,
    scope: mutationScope,
    mutationFn: async ({ item, to }) => {
      if (!isNonEmptyString(serviceTypeId) || !isNonEmptyString(planId)) {
        throw new Error("A service type and plan must be selected.");
      }
      return await savePlannedSong({ serviceTypeId, planId }, item.id, to);
    },
    onMutate: async ({ item, to }) => {
      setPendingItemId(item.id);
      await queryClient.cancelQueries({ queryKey });
      return {
        snapshot: applyPlanItemsOptimisticUpdate(
          queryClient,
          queryKey,
          (current) =>
            current.map((candidate) =>
              candidate.id === item.id ? { ...candidate, ...to } : candidate
            )
        ),
      };
    },
    onSuccess: (updatedItem) => {
      changePlanItems(queryClient, queryKey, (current = EMPTY_PLAN_ITEMS) =>
        replacePlanItem(current, updatedItem)
      );
    },
    onError: (error, _input, context) => {
      restorePlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      toast.error(failureMessage(error, "Couldn’t swap the song."));
    },
    onSettled: (_result, error, { item, to }, context) => {
      discardPlanItemsSnapshot(queryClient, queryKey, context?.snapshot);
      setPendingItemId(null);
      settlePlanItems(
        {
          kind: "item",
          songIds: [...(item.song === null ? [] : [item.song.id]), to.song.id],
          filesChanged: true,
        },
        error
      );
    },
  });

  const writeSong = async (itemId: string, to: PlannedSong) => {
    const item = items.find((candidate) => candidate.id === itemId);
    if (item !== undefined) {
      await commitPendingDeletes();
      await swapSongMutation.mutateAsync({ item, to });
    }
  };

  const writeEdit = async (edit: PlanItemEdit) => {
    await commitPendingDeletes();
    await updateItemMutation.mutateAsync(edit);
  };
  const setNote = async (input: SetNoteInput) => {
    await commitPendingDeletes();
    await writeNote(input);
  };

  const setOrder = async (input: SetOrderInput) => {
    await commitPendingDeletes();
    await writeOrder(input);
  };

  const setLeader = async (input: SetLeaderInput) => {
    await commitPendingDeletes();
    await writeLeader(input);
  };

  /** Saves a change that `inverse` takes back; a refused change leaves nothing to undo. */
  const writeUndoable = async (
    inverse: PlanChange,
    write: () => Promise<void>
  ) => {
    history.record(inverse);
    try {
      await write();
    } catch (error) {
      history.forget(inverse);
      throw error;
    }
  };

  const reorderUndoably = async (
    nextItems: PlanItem[],
    movedItemId: string,
    movedWith?: readonly string[]
  ) => {
    if (planItemsHaveSameOrder(items, nextItems)) {
      return;
    }
    await writeUndoable(
      {
        kind: "move",
        itemId: movedItemId,
        order: items.map((item) => item.id),
        movedWith,
      },
      async () => {
        await reorderTo(nextItems);
      }
    );
  };

  /** Shows a change from the history now and saves it. */
  const applyChange = async (change: PlanChange) => {
    switch (change.kind) {
      case "move": {
        await reorderTo(
          returnPlanItem(items, change.itemId, change.order, change.movedWith)
        );
        return;
      }
      case "edit": {
        await writeEdit(change.edit);
        return;
      }
      case "note": {
        await setNote(change.note);
        return;
      }
      case "song": {
        await writeSong(change.itemId, change.to);
        return;
      }
      case "order": {
        await setOrder(change);
        return;
      }
      case "leader": {
        await setLeader(change);
        return;
      }
      case "restore": {
        for (const id of [change.itemId, ...(change.removedWith ?? [])]) {
          restoreItem(id);
        }
        return;
      }
      case "remove": {
        const item = items.find((candidate) => candidate.id === change.itemId);
        if (item !== undefined) {
          hideItem(item, {
            to: change.to,
            along: savedRows(change.removedWith ?? []),
          });
        }
        return;
      }
      default: {
        change satisfies never;
      }
    }
  };

  /** Undoes or redoes one change. Returns the item it was on, or null with none left. */
  const stepHistory = (direction: HistoryDirection): string | null => {
    const step = history.take(direction, (change) =>
      stepOf(items, new Set(pendingDeletes.current.keys()), change)
    );
    if (step === null) {
      return null;
    }
    void (async () => {
      try {
        await applyChange(step.change);
      } catch {
        // The write reported its own failure and put the plan back; so does this.
        history.giveBack(direction, step);
      }
    })();
    return step.itemId;
  };

  const addSongToPlan = async (
    song: SongCatalogEntry,
    isNew: boolean,
    insertion?: PlanInsertion
  ) => {
    if (isNew) {
      // Nothing has loaded its arrangement yet, and it should land with it.
      await prefetchSongOptions(song.id);
    }
    await commitPendingDeletes();
    return await addSongMutation.mutateAsync({
      song,
      insertion,
      optimisticItemId: `optimistic-song-${song.id}-${crypto.randomUUID()}`,
    });
  };

  /** Adds a written list's songs after a row, in the list's order. */
  const addSongList = async (
    songs: readonly ListedSong[],
    insertion: PlanInsertion | undefined
  ) => {
    if (!isNonEmptyString(serviceTypeId) || !isNonEmptyString(planId)) {
      return;
    }
    await commitPendingDeletes();
    addSongsToSet(
      queryClient,
      {
        serviceTypeId,
        planId,
        timeId: null,
        afterItemId: insertion?.afterItemId,
      },
      "this plan",
      songs.map(songFromList),
      (added) => {
        for (const { id } of added) {
          history.record({ kind: "remove", itemId: id });
        }
      }
    );
  };

  /** Puts a song in an item's place, with the arrangement and key it was last used with. */
  const swapSong = async (
    itemId: string,
    song: SongCatalogEntry,
    isNew: boolean
  ) => {
    const item = items.find((candidate) => candidate.id === itemId);
    const from = item === undefined ? null : plannedSongOf(item);
    if (
      from === null ||
      from.song.id === song.id ||
      !isNonEmptyString(serviceTypeId)
    ) {
      return;
    }
    if (isNew) {
      // As when adding it: nothing has loaded its arrangement yet.
      await prefetchSongOptions(song.id);
    }
    const options =
      queryClient.getQueryData<SongOptionSet | null>(
        createSongOptionsQueryOptions(song.id, serviceTypeId).queryKey
      ) ?? null;
    await writeUndoable({ kind: "song", itemId, to: from }, async () => {
      await writeSong(itemId, suggestedPlannedSong(song, options));
    });
  };

  return {
    items,
    canUndo,
    stepHistory,
    handleSetNote: async (input: SetNoteInput) => {
      const item = items.find((candidate) => candidate.id === input.itemId);
      await writeUndoable(
        { kind: "note", note: { ...input, content: noteContent(item, input) } },
        async () => {
          await setNote(input);
        }
      );
    },
    handleSetOrder: async ({ itemId, order }: SetOrderInput) => {
      const item = items.find((candidate) => candidate.id === itemId);
      const before = item === undefined ? [] : playedSequence(item);
      if (before.length === 0) {
        // Planning Center can't go back to no order at all.
        await setOrder({ itemId, order });
        return;
      }
      await writeUndoable(
        { kind: "order", itemId, songId: item?.song?.id, order: before },
        async () => {
          await setOrder({ itemId, order });
        }
      );
    },
    handleSetLeader: async ({ itemId, leader, leads }: SetLeaderInput) => {
      await writeUndoable(
        { kind: "leader", itemId, leader, leads: !leads },
        async () => {
          await setLeader({ itemId, leader, leads });
        }
      );
    },
    isLoading,
    planItemsQuery,
    seenSongs,
    songPickerOpen,
    pendingItemId,
    pendingSongId,
    isCreatingBasicItem: createItemMutation.isPending,
    isSavingItem: updateItemMutation.isPending,
    setSongPickerOpen,
    createBasicItem: async (
      kind: "header" | "item",
      insertion?: PlanInsertion
    ) => {
      await commitPendingDeletes();
      return await createItemMutation.mutateAsync({
        kind,
        insertion,
        optimisticItemId: `optimistic-${kind}-${crypto.randomUUID()}`,
      });
    },
    addSongToPlan,
    addSongList,
    swapSong,
    duplicateItem,
    removeItem,
    moveSong,
    reorderItems: async (
      nextItems: PlanItem[],
      movedItemId: string,
      movedWith: readonly string[]
    ) => {
      await reorderUndoably(nextItems, movedItemId, movedWith);
    },
    /** Moves neighboring rows one place, as one change. */
    moveRows: async (rowIds: readonly string[], offset: -1 | 1) => {
      const [itemId, ...along] = rowIds;
      if (itemId !== undefined) {
        await reorderUndoably(
          shiftPlanRows(items, rowIds, offset),
          itemId,
          along
        );
      }
    },
    getItemIntentProps,
    saveItem: async (input: PlanItemEdit) => {
      if (!planItemDraftChangesItem(input.item, input.draft, input.length)) {
        return;
      }
      const inverse = invertPlanItemEdit(input);
      if (inverse === null) {
        // Undoing older changes past one that can't be undone would only confuse.
        history.clear();
        await writeEdit(input);
        return;
      }
      await writeUndoable({ kind: "edit", edit: inverse }, async () => {
        await writeEdit(input);
      });
    },
  };
};
