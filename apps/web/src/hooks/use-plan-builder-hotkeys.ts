import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { useHotkey } from "@tanstack/react-hotkeys";

import { PLAN_BUILDER_SHORTCUTS } from "@/lib/app-hotkeys";
import { isOnDragHandle } from "@/lib/drag-handle-keys";
import { outsideTextFields } from "@/lib/outside-text-fields";

type PlanBuilderShortcutId = (typeof PLAN_BUILDER_SHORTCUTS)[number]["id"];

const bindingOf = (id: PlanBuilderShortcutId) => {
  const found = PLAN_BUILDER_SHORTCUTS.find((entry) => entry.id === id);
  if (found === undefined) {
    throw new Error(`Unknown plan builder shortcut: ${id}`);
  }
  return found.binding;
};

interface UsePlanBuilderHotkeysOptions {
  /** Off while a dialog, picker, or drag has the keyboard. */
  enabled: boolean;
  /** Without it the keys only move through the rows and open them. */
  canEdit: boolean;
  items: readonly PlanItem[];
  /** The row the keys are on: the last one reached, when several are selected. */
  selectedItemId: string | null;
  onSelect: (itemId: string | null) => void;
  /** Selects every row from the first one selected to this one. */
  onExtend: (itemId: string) => void;
  onMove: (itemId: string, offset: -1 | 1) => void;
  onToggleDetails: (itemId: string) => void;
  onRemove: (itemId: string) => void;
  onAddSong: () => void;
  onAddBasic: (kind: "header" | "item") => void;
  onDuplicate: (itemId: string) => void;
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
  onExtend,
  onMove,
  onToggleDetails,
  onDuplicate,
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

  const rowAt = (offset: -1 | 1) => {
    if (selected === null) {
      return offset === 1 ? items[0] : items.at(-1);
    }
    return items[selectedIndex + offset] ?? selected;
  };
  const step = (offset: -1 | 1) => {
    onSelect(rowAt(offset)?.id ?? null);
  };
  const extend = (offset: -1 | 1) => {
    const row = rowAt(offset);
    if (row !== undefined) {
      onExtend(row.id);
    }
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
  const extendDown = () => {
    extend(1);
  };
  const extendUp = () => {
    extend(-1);
  };
  useHotkey(bindingOf("plan.extendDown"), extendDown, editing);
  useHotkey("Shift+ArrowDown", extendDown, editing);
  useHotkey(bindingOf("plan.extendUp"), extendUp, editing);
  useHotkey("Shift+ArrowUp", extendUp, editing);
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
  // One a press: a held key would clear the plan, or fill it.
  const oncePerPress = { ...editingRow, requireReset: true };
  useHotkey(
    bindingOf("plan.duplicate"),
    withSelection(onDuplicate),
    oncePerPress
  );
  const removeSelected = withSelection(onRemove);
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
