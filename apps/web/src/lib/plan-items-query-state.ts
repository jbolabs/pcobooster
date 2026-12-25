import { failureStatus } from "@pcobooster/client/product-client";
import type { DraftState } from "@pcobooster/planning-center-models/plan-item-draft";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import type { QueryClient, QueryKey } from "@tanstack/react-query";

import { savedPlanItems } from "@/lib/plan-cache";
import { queryKeys } from "@/lib/query-keys";
import { rememberOwnChange } from "@/lib/seen-songs";
import { clearCachedSongOptionsForSong } from "@/lib/song-options-cache";
import { clearCachedSongSearch } from "@/lib/song-search-cache";

export type PlanItemsQueryKey = ReturnType<typeof queryKeys.planItems>;

export const PLAN_ITEMS_MUTATION_RECONCILE_DELAY_MS = 2500;
export const PLAN_SONG_OPTIONS_PREFETCH_LIMIT = 6;

const activeRefetchTimers = new WeakMap<
  QueryClient,
  Map<
    string,
    { timer: ReturnType<typeof setTimeout>; keys: Map<string, QueryKey> }
  >
>();

export type PlanItemsChange =
  | { kind: "rejected" }
  | { kind: "order" }
  | { kind: "item"; songIds: readonly string[]; filesChanged: boolean };

/** Known rejections changed nothing; uncertain outcomes reconcile the attempted edit's targets. */
export const failedPlanItemsChange = (
  error: Error,
  attempted: PlanItemsChange
): PlanItemsChange => {
  const status = failureStatus(error);
  return status !== undefined && status >= 400 && status < 500
    ? { kind: "rejected" }
    : attempted;
};

export const changedPlanItem = (
  before: PlanItem,
  after: PlanItem
): PlanItemsChange => {
  const filesChanged =
    before.song?.id !== after.song?.id ||
    before.arrangement?.id !== after.arrangement?.id ||
    before.key?.id !== after.key?.id ||
    before.layout?.id !== after.layout?.id;
  return {
    kind: "item",
    songIds: filesChanged
      ? [
          ...new Set(
            [before.song?.id, after.song?.id].filter(
              (id): id is string => id !== undefined
            )
          ),
        ]
      : [],
    filesChanged,
  };
};

export const attemptedPlanItemChange = (
  item: PlanItem,
  draft: Pick<DraftState, "arrangementId" | "keyId">
): PlanItemsChange => {
  const filesChanged =
    (item.arrangement?.id ?? "") !== draft.arrangementId ||
    (item.key?.id ?? "") !== draft.keyId;
  return {
    kind: "item",
    songIds: filesChanged && item.song ? [item.song.id] : [],
    filesChanged,
  };
};

export interface PlanItemsOptimisticSnapshot {
  previousItems: PlanItem[];
  nextItems: PlanItem[];
}

const pendingSnapshots = new WeakMap<
  QueryClient,
  Map<string, Set<PlanItemsOptimisticSnapshot>>
>();

export const discardPlanItemsSnapshot = (
  queryClient: QueryClient,
  queryKey: PlanItemsQueryKey,
  snapshot: PlanItemsOptimisticSnapshot | undefined
) => {
  const clientSnapshots = pendingSnapshots.get(queryClient);
  const key = JSON.stringify(queryKey);
  const snapshots = clientSnapshots?.get(key);
  if (snapshot !== undefined) {
    snapshots?.delete(snapshot);
  }
  if (snapshots?.size === 0) {
    clientSnapshots?.delete(key);
  }
};

export const collectPlanSongOptionPrefetchIds = (
  items: PlanItem[],
  limit = PLAN_SONG_OPTIONS_PREFETCH_LIMIT
): string[] => {
  if (limit <= 0) {
    return [];
  }

  const songIds = new Set<string>();
  for (const item of items) {
    if (item.song?.id === undefined || item.song.id.length === 0) {
      continue;
    }
    songIds.add(item.song.id);
    if (songIds.size >= limit) {
      break;
    }
  }

  return [...songIds];
};

/**
 * Changes a plan's items as this person did, here or in an answer to them. A read replaces the
 * items without coming through here, so what it changes is someone else's.
 */
export const changePlanItems = (
  queryClient: QueryClient,
  queryKey: PlanItemsQueryKey,
  update: (items: PlanItem[] | undefined) => PlanItem[] | undefined
): void => {
  const before = queryClient.getQueryData<PlanItem[]>(queryKey);
  const after = queryClient.setQueryData<PlanItem[]>(queryKey, update(before));
  const { 2: planId } = queryKey;
  if (planId !== null && after !== undefined) {
    rememberOwnChange(planId, before ?? [], after);
  }
};

export const applyPlanItemsOptimisticUpdate = (
  queryClient: QueryClient,
  queryKey: PlanItemsQueryKey,
  update: (items: PlanItem[]) => PlanItem[]
): PlanItemsOptimisticSnapshot => {
  // A tab closed before the write answers must not reopen on the plan as it was.
  savedPlanItems.clear();
  const previousItems = queryClient.getQueryData<PlanItem[]>(queryKey) ?? [];
  const nextItems = update(previousItems);
  changePlanItems(queryClient, queryKey, () => nextItems);
  const snapshot = { previousItems, nextItems };
  let clientSnapshots = pendingSnapshots.get(queryClient);
  if (clientSnapshots === undefined) {
    clientSnapshots = new Map();
    pendingSnapshots.set(queryClient, clientSnapshots);
  }
  const key = JSON.stringify(queryKey);
  let snapshots = clientSnapshots.get(key);
  if (snapshots === undefined) {
    snapshots = new Set();
    clientSnapshots.set(key, snapshots);
  }
  snapshots.add(snapshot);
  return snapshot;
};

const restorePlanItemFields = (
  before: PlanItem,
  applied: PlanItem,
  current: PlanItem
): PlanItem => {
  const field = <Key extends keyof PlanItem>(key: Key): PlanItem[Key] =>
    Object.is(current[key], applied[key]) ? before[key] : current[key];
  return {
    ...current,
    title: field("title"),
    itemType: field("itemType"),
    servicePosition: field("servicePosition"),
    length: field("length"),
    description: field("description"),
    htmlDetails: field("htmlDetails"),
    customArrangementSequence: field("customArrangementSequence"),
    song: field("song"),
    arrangement: field("arrangement"),
    key: field("key"),
    layout: field("layout"),
    notes: field("notes"),
  };
};

const rollbackPlanItems = (
  snapshot: PlanItemsOptimisticSnapshot,
  current: PlanItem[]
): PlanItem[] => {
  const before = new Map(snapshot.previousItems.map((item) => [item.id, item]));
  const applied = new Map(snapshot.nextItems.map((item) => [item.id, item]));
  const restored = current.flatMap((item) => {
    const previous = before.get(item.id);
    const next = applied.get(item.id);
    if (next === undefined) {
      return [item];
    }
    if (previous === undefined) {
      return [];
    }
    return [restorePlanItemFields(previous, next, item)];
  });
  // Undo a reorder only if a later edit hasn't changed that relative order.
  const existingIds = new Set(restored.map((item) => item.id));
  const originalOrder = snapshot.previousItems.filter((item) =>
    existingIds.has(item.id)
  );
  const appliedOrder = snapshot.nextItems.filter(
    (item) => before.has(item.id) && existingIds.has(item.id)
  );
  const currentOrder = restored.filter((item) => before.has(item.id));
  const canRestoreOrder =
    before.size === applied.size &&
    current.length === snapshot.nextItems.length &&
    currentOrder.length === appliedOrder.length &&
    currentOrder.every((item, index) => item.id === appliedOrder[index]?.id);
  const restoredById = new Map(restored.map((item) => [item.id, item]));
  const original = originalOrder.values();
  return restored.map((item, index) => {
    const originalId =
      canRestoreOrder && before.has(item.id)
        ? original.next().value?.id
        : undefined;
    return {
      ...(originalId === undefined
        ? item
        : (restoredById.get(originalId) ?? item)),
      sequence: index + 1,
    };
  });
};

export const restorePlanItemsSnapshot = (
  queryClient: QueryClient,
  queryKey: PlanItemsQueryKey,
  snapshot: PlanItemsOptimisticSnapshot | undefined
) => {
  if (snapshot === undefined) {
    return;
  }
  const snapshots = pendingSnapshots
    .get(queryClient)
    ?.get(JSON.stringify(queryKey));
  let followsFailedEdit = false;
  for (const pending of snapshots ?? []) {
    if (pending === snapshot) {
      followsFailedEdit = true;
    } else if (followsFailedEdit) {
      // Later edits must not restore a rejected value captured from this edit.
      pending.previousItems = rollbackPlanItems(
        snapshot,
        pending.previousItems
      );
      pending.nextItems = rollbackPlanItems(snapshot, pending.nextItems);
    }
  }
  changePlanItems(queryClient, queryKey, (current = []) =>
    rollbackPlanItems(snapshot, current)
  );
  discardPlanItemsSnapshot(queryClient, queryKey, snapshot);
};

export const settlePlanItemsQuery = (
  queryClient: QueryClient,
  queryKey: PlanItemsQueryKey,
  change: PlanItemsChange
) => {
  const [, serviceTypeId, planId] = queryKey;
  const relatedKeys: QueryKey[] = [];
  if (change.kind !== "rejected") {
    savedPlanItems.clear();
    relatedKeys.push(queryKey);
  }
  if (change.kind === "item") {
    if (change.songIds.length > 0) {
      clearCachedSongSearch();
    }
    for (const songId of change.songIds) {
      clearCachedSongOptionsForSong(songId);
      relatedKeys.push(queryKeys.songHistory(songId), [
        queryKeys.songOptions(songId, null)[0],
        songId,
      ]);
    }
    if (change.filesChanged && serviceTypeId !== null && planId !== null) {
      relatedKeys.push(queryKeys.planFiles(serviceTypeId, planId));
    }
  }
  for (const relatedKey of relatedKeys) {
    void queryClient.invalidateQueries({
      queryKey: relatedKey,
      refetchType: "none",
    });
  }

  let clientTimers = activeRefetchTimers.get(queryClient);
  if (!clientTimers) {
    clientTimers = new Map();
    activeRefetchTimers.set(queryClient, clientTimers);
  }

  const timerKey = JSON.stringify(queryKey);
  const currentTimer = clientTimers.get(timerKey);
  if (currentTimer) {
    clearTimeout(currentTimer.timer);
  }
  const keys = currentTimer?.keys ?? new Map<string, QueryKey>();
  for (const key of relatedKeys) {
    keys.set(JSON.stringify(key), key);
  }
  if (keys.size === 0) {
    return;
  }

  const nextTimer = setTimeout(() => {
    // The last pending edit schedules its own reconciliation when it settles.
    if (queryClient.isMutating({ mutationKey: queryKey }) === 0) {
      clientTimers.delete(timerKey);
      for (const relatedKey of keys.values()) {
        void queryClient.refetchQueries({
          queryKey: relatedKey,
          type: "active",
        });
      }
    }
  }, PLAN_ITEMS_MUTATION_RECONCILE_DELAY_MS);
  clientTimers.set(timerKey, { timer: nextTimer, keys });
};
