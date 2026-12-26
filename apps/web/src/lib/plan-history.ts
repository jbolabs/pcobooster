import type { NoteCategory } from "@pcobooster/contracts/http/plan-items";
import { isSameLeader } from "@pcobooster/planning-center-models/item-leaders";
import {
  invertPlanItemEdit,
  reapplyPlanItemEdit,
} from "@pcobooster/planning-center-models/plan-item-edit";
import type { PlanItemEdit } from "@pcobooster/planning-center-models/plan-item-edit";
import {
  planItemDraftChangesItem,
  planItemsHaveSameOrder,
  returnPlanItem,
} from "@pcobooster/planning-center-models/plan-item-order";
import { plannedSongOf } from "@pcobooster/planning-center-models/planned-song";
import type { PlannedSong } from "@pcobooster/planning-center-models/planned-song";
import { playedSequence } from "@pcobooster/planning-center-models/practice";
import { isSameSectionOrder } from "@pcobooster/planning-center-models/section-order";
import type {
  PlanItem,
  PlanItemLeader,
} from "@pcobooster/planning-center-models/types";

/** Older changes than this many are forgotten. */
const HISTORY_LIMIT = 50;

interface NoteChange {
  readonly itemId: string;
  readonly category: NoteCategory;
  readonly content: string;
}

/** The plan a song was moved to, and which of its services, when it holds several. */
export interface SongMove {
  readonly serviceTypeId: string;
  readonly planId: string;
  readonly timeId: string | null;
  readonly dateLabel: string;
}

/** One change to a run sheet, kept so it can be made to take back another. */
export type PlanChange =
  /** Put the item back where it was in `order`, with the rows a header took along. */
  | {
      kind: "move";
      itemId: string;
      order: readonly string[];
      movedWith?: readonly string[];
    }
  | { kind: "edit"; edit: PlanItemEdit }
  | { kind: "note"; note: NoteChange }
  /** Put a song in the item in place of the one it has. */
  | { kind: "song"; itemId: string; to: PlannedSong }
  /** Play the song's sections in this order. */
  | {
      kind: "order";
      itemId: string;
      songId: string | undefined;
      order: readonly string[];
    }
  | { kind: "leader"; itemId: string; leader: PlanItemLeader; leads: boolean }
  /** With `to`, the song goes to that plan rather than away. A header can take rows along. */
  | {
      kind: "remove";
      itemId: string;
      to?: SongMove;
      removedWith?: readonly string[];
    }
  /** Possible only until the removal reaches Planning Center. */
  | {
      kind: "restore";
      itemId: string;
      to?: SongMove;
      removedWith?: readonly string[];
    };

export type HistoryDirection = "undo" | "redo";

/** A change that would do something now, and the one that takes it back. */
export interface HistoryStep {
  readonly itemId: string;
  readonly change: PlanChange;
  readonly inverse: PlanChange;
}

/** One team's note on an item as it is now. */
export const noteContent = (
  item: PlanItem | undefined,
  { category }: Pick<NoteChange, "category">
): string =>
  item?.notes?.find((note) => note.category === category.name)?.content ?? "";

const editStep = (
  item: PlanItem | undefined,
  recorded: PlanItemEdit
): HistoryStep | null => {
  // Another song's arrangement and key can't go on this one.
  if (item === undefined || item.song?.id !== recorded.item.song?.id) {
    return null;
  }
  const edit = reapplyPlanItemEdit(recorded, item);
  const inverse = invertPlanItemEdit(edit);
  return inverse !== null &&
    planItemDraftChangesItem(item, edit.draft, edit.length)
    ? {
        itemId: item.id,
        change: { kind: "edit", edit },
        inverse: { kind: "edit", edit: inverse },
      }
    : null;
};

const noteStep = (
  item: PlanItem | undefined,
  note: NoteChange
): HistoryStep | null => {
  const content = noteContent(item, note);
  return item === undefined || content === note.content
    ? null
    : {
        itemId: item.id,
        change: { kind: "note", note },
        inverse: { kind: "note", note: { ...note, content } },
      };
};

const songStep = (
  item: PlanItem | undefined,
  change: Extract<PlanChange, { kind: "song" }>
): HistoryStep | null => {
  const from = item === undefined ? null : plannedSongOf(item);
  return from === null || from.song.id === change.to.song.id
    ? null
    : {
        itemId: change.itemId,
        change,
        inverse: { kind: "song", itemId: change.itemId, to: from },
      };
};

const orderStep = (
  item: PlanItem | undefined,
  change: Extract<PlanChange, { kind: "order" }>
): HistoryStep | null => {
  // Another song has its own sections.
  const order =
    item === undefined || item.song?.id !== change.songId
      ? []
      : playedSequence(item);
  return order.length === 0 || isSameSectionOrder(order, change.order)
    ? null
    : { itemId: change.itemId, change, inverse: { ...change, order } };
};

const leaderStep = (
  item: PlanItem | undefined,
  change: Extract<PlanChange, { kind: "leader" }>
): HistoryStep | null => {
  const leads = (item?.leaders ?? []).some((leader) =>
    isSameLeader(leader, change.leader)
  );
  return item === undefined || leads === change.leads
    ? null
    : { itemId: item.id, change, inverse: { ...change, leads } };
};

/** What a recorded change does to the plan as it is now, or null when it would do nothing. */
export const stepOf = (
  items: PlanItem[],
  removedItemIds: ReadonlySet<string>,
  change: PlanChange
): HistoryStep | null => {
  const find = (itemId: string) => items.find((item) => item.id === itemId);
  switch (change.kind) {
    case "move": {
      const { itemId, order, movedWith } = change;
      return planItemsHaveSameOrder(
        items,
        returnPlanItem(items, itemId, order, movedWith)
      )
        ? null
        : {
            itemId,
            change,
            inverse: { ...change, order: items.map(({ id }) => id) },
          };
    }
    case "edit": {
      return editStep(find(change.edit.item.id), change.edit);
    }
    case "note": {
      return noteStep(find(change.note.itemId), change.note);
    }
    case "song": {
      return songStep(find(change.itemId), change);
    }
    case "order": {
      return orderStep(find(change.itemId), change);
    }
    case "leader": {
      return leaderStep(find(change.itemId), change);
    }
    case "restore": {
      const { itemId } = change;
      return removedItemIds.has(itemId)
        ? { itemId, change, inverse: { ...change, kind: "remove" } }
        : null;
    }
    case "remove": {
      const { itemId } = change;
      return find(itemId) === undefined
        ? null
        : { itemId, change, inverse: { ...change, kind: "restore" } };
    }
    default: {
      return null;
    }
  }
};

const isRestoreOf = (itemId: string) => (change: PlanChange) =>
  change.kind === "restore" && change.itemId === itemId;

/** The changes made to one plan, newest last, for as long as it stays open. */
export const createPlanHistory = () => {
  let undos: readonly PlanChange[] = [];
  let redos: readonly PlanChange[] = [];
  const listeners = new Set<() => void>();
  const set = (
    nextUndos: readonly PlanChange[],
    nextRedos: readonly PlanChange[]
  ) => {
    undos = nextUndos.slice(-HISTORY_LIMIT);
    redos = nextRedos;
    for (const listener of listeners) {
      listener();
    }
  };
  const keepBoth = (keep: (change: PlanChange) => boolean) => {
    set(undos.filter(keep), redos.filter(keep));
  };

  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    canUndo: () => undos.length > 0,
    /** Remembers how to take back a change just made. */
    record: (inverse: PlanChange) => {
      set([...undos, inverse], []);
    },
    forget: (change: PlanChange) => {
      keepBoth((kept) => kept !== change);
    },
    forgetRestore: (itemId: string) => {
      const isRestore = isRestoreOf(itemId);
      keepBoth((change) => !isRestore(change));
    },
    /**
     * A removal reached Planning Center for good. What came before it goes too, so undo
     * never skips over a removal to change something older.
     */
    endRestore: (itemId: string) => {
      const isRestore = isRestoreOf(itemId);
      set(
        undos.slice(undos.findIndex(isRestore) + 1),
        redos.slice(redos.findIndex(isRestore) + 1)
      );
    },
    clear: () => {
      set([], []);
    },
    /** Moves the newest change that still does something to the other side. */
    take: (
      direction: HistoryDirection,
      toStep: (change: PlanChange) => HistoryStep | null
    ): HistoryStep | null => {
      let left = direction === "undo" ? undos : redos;
      let step: HistoryStep | null = null;
      while (step === null) {
        const change = left.at(-1);
        if (change === undefined) {
          break;
        }
        left = left.slice(0, -1);
        step = toStep(change);
      }
      const taken = step === null ? [] : [step.inverse];
      if (direction === "undo") {
        set(left, [...redos, ...taken]);
      } else {
        set([...undos, ...taken], left);
      }
      return step;
    },
    /** Returns a change Planning Center refused, so it can be tried again. */
    giveBack: (
      direction: HistoryDirection,
      { change, inverse }: HistoryStep
    ) => {
      const others = (changes: readonly PlanChange[]) =>
        changes.filter((kept) => kept !== inverse);
      if (direction === "undo") {
        set([...undos, change], others(redos));
      } else {
        set(others(undos), [...redos, change]);
      }
    },
  };
};
