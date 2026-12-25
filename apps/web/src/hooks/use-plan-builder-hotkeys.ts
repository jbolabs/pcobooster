import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { useHotkey } from "@tanstack/react-hotkeys";

import { PLAN_BUILDER_SHORTCUTS } from "@/lib/app-hotkeys";
import { isOnDragHandle } from "@/lib/drag-handle-keys";

type PlanBuilderShortcutId = (typeof PLAN_BUILDER_SHORTCUTS)[number]["id"];

const bindingOf = (id: PlanBuilderShortcutId) => {
  const found = PLAN_BUILDER_SHORTCUTS.find((entry) => entry.id === id);
  if (found === undefined) {
    throw new Error(`Unknown plan builder shortcut: ${id}`);
  }
  return found.binding;
};

/** Leaves the key to a text field, which has its own undo for what was typed. */
const outsideTextFields = (action: () => void) => (event: KeyboardEvent) => {
  const { target } = event;
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement
  ) {
    return;
  }
  event.preventDefault();
  action();
};

interface UsePlanBuilderHotkeysOptions {
  /** Off while a dialog, picker, or drag has the keyboard. */
  enabled: boolean;
  /** Without it the keys only move through the rows and open them. */
  canEdit: boolean;
  items: readonly PlanItem[];
  selectedItemId: string | null;
  onSelect: (itemId: string | null) => void;
  onMove: (itemId: string, offset: -1 | 1) => void;
  onToggleDetails: (itemId: string) => void;
  onRemove: (itemId: string) => void;
  onAddSong: () => void;
  onAddBasic: (kind: "header" | "item") => void;
  onUndo: () => void;
  onRedo: () => void;
  /** Escape hides the details first, then clears the selection. */
  onEscape: () => void;
}

/** The run sheet's keyboard: move through rows, rearrange them, and add at the insertion line. */
export const usePlanBuilderHotkeys = ({
  enabled,
  canEdit,
  items,
  selectedItemId,
  onSelect,
  onMove,
  onToggleDetails,
  onRemove,
  onAddSong,
  onAddBasic,
  onUndo,
  onRedo,
  onEscape,
}: UsePlanBuilderHotkeysOptions) => {
  const selectedIndex =
    selectedItemId === null
      ? -1
      : items.findIndex((item) => item.id === selectedItemId);
  const selected = items[selectedIndex] ?? null;

  const step = (offset: -1 | 1) => {
    if (items.length === 0) {
      return;
    }
    if (selected === null) {
      onSelect((offset === 1 ? items[0] : items.at(-1))?.id ?? null);
      return;
    }
    const nextIndex = Math.min(
      items.length - 1,
      Math.max(0, selectedIndex + offset)
    );
    onSelect(items[nextIndex]?.id ?? null);
  };
  const removeSelected = () => {
    if (selected === null) {
      return;
    }
    const neighbor = items[selectedIndex + 1] ?? items[selectedIndex - 1];
    onRemove(selected.id);
    onSelect(neighbor?.id ?? null);
  };
  const withSelection = (action: (itemId: string) => void) => () => {
    if (selected !== null) {
      action(selected.id);
    }
  };

  const anywhere = { enabled, ignoreInputs: true } as const;
  const onRow = { enabled: enabled && selected !== null, ignoreInputs: true };
  const editing = { enabled: enabled && canEdit, ignoreInputs: true };
  const editingRow = { ...onRow, enabled: onRow.enabled && canEdit };
  useHotkey(
    bindingOf("plan.next"),
    () => {
      step(1);
    },
    anywhere
  );
  useHotkey(
    "ArrowDown",
    (event) => {
      if (!isOnDragHandle(event)) {
        step(1);
      }
    },
    anywhere
  );
  useHotkey(
    bindingOf("plan.previous"),
    () => {
      step(-1);
    },
    anywhere
  );
  useHotkey(
    "ArrowUp",
    (event) => {
      if (!isOnDragHandle(event)) {
        step(-1);
      }
    },
    anywhere
  );
  useHotkey(
    bindingOf("plan.moveDown"),
    withSelection((itemId) => {
      onMove(itemId, 1);
    }),
    editingRow
  );
  useHotkey(
    bindingOf("plan.moveUp"),
    withSelection((itemId) => {
      onMove(itemId, -1);
    }),
    editingRow
  );
  useHotkey(bindingOf("plan.details"), withSelection(onToggleDetails), onRow);
  // One removal a press: a held key would clear the plan.
  const oncePerPress = { ...editingRow, requireReset: true };
  useHotkey(bindingOf("plan.remove"), removeSelected, oncePerPress);
  useHotkey("Delete", removeSelected, oncePerPress);
  useHotkey(bindingOf("plan.addSong"), onAddSong, editing);
  useHotkey(
    bindingOf("plan.addHeader"),
    () => {
      onAddBasic("header");
    },
    editing
  );
  useHotkey(
    bindingOf("plan.addItem"),
    () => {
      onAddBasic("item");
    },
    editing
  );
  // One change a press. Works from a dropdown just changed, which `ignoreInputs` would skip.
  const undoOptions = {
    enabled: editing.enabled,
    ignoreInputs: false,
    preventDefault: false,
    requireReset: true,
  };
  useHotkey(bindingOf("plan.undo"), outsideTextFields(onUndo), undoOptions);
  useHotkey(bindingOf("plan.redo"), outsideTextFields(onRedo), undoOptions);
  useHotkey(bindingOf("plan.clear"), onEscape, onRow);
};
