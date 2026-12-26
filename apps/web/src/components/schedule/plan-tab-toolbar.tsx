import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { CopyPlus, Music2, Plus, Trash2, Type, Undo2, X } from "lucide-react";

import { RepeatItem } from "@/components/schedule/repeat-item";
import { ShortcutButton } from "@/components/schedule/shortcut-button";
import { Button } from "@/components/ui/button";
import { useDoubleClickGuard } from "@/hooks/use-double-click-guard";
import { PLAN_BUILDER_SHORTCUTS } from "@/lib/app-hotkeys";

interface PlanTabToolbarProps {
  /** With several, what can be done with them takes the place of adding. */
  selectedRows: readonly PlanItem[];
  serviceTypeId: string | null;
  planId: string | null;
  /** Act on every selected row, given one of them. */
  onDuplicate: (itemId: string) => void;
  onRemove: (itemId: string) => void;
  onClear: () => void;
  isCreatingBasicItem?: boolean;
  disabled?: boolean;
  canUndo: boolean;
  onUndo: () => void;
  onAddSong: () => void;
  onAddBasic: (kind: "header" | "item") => void;
}

/** What only a selection needs. */
type SelectionProp =
  | "selectedRows"
  | "serviceTypeId"
  | "planId"
  | "onDuplicate"
  | "onRemove"
  | "onClear";

const bindingOf = (
  id:
    | "plan.addSong"
    | "plan.addHeader"
    | "plan.addItem"
    | "plan.undo"
    | "plan.duplicate"
    | "plan.remove"
    | "plan.clear"
) => PLAN_BUILDER_SHORTCUTS.find((entry) => entry.id === id)?.binding ?? null;

/** What can be done with the selected rows together. */
const SelectionActions = ({
  selectedRows,
  firstRow,
  serviceTypeId,
  planId,
  onDuplicate,
  onRemove,
  onClear,
}: Pick<PlanTabToolbarProps, SelectionProp> & { firstRow: PlanItem }) => (
  <>
    <output className="px-2.5 text-sm whitespace-nowrap tabular-nums">
      {selectedRows.length} selected
    </output>
    <ShortcutButton
      label="Duplicate"
      binding={bindingOf("plan.duplicate")}
      render={
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            onDuplicate(firstRow.id);
          }}
        />
      }
    >
      <CopyPlus />
      {/* A phone has room for the icons only. */}
      <span className="@max-[32rem]:sr-only">Duplicate</span>
    </ShortcutButton>
    <RepeatItem
      shownIn="bar"
      item={firstRow}
      rowIds={selectedRows.map(({ id }) => id)}
      serviceTypeId={serviceTypeId}
      planId={planId}
    />
    <ShortcutButton
      label="Remove"
      binding={bindingOf("plan.remove")}
      render={
        <Button
          type="button"
          variant="ghost-destructive"
          size="sm"
          onClick={() => {
            onRemove(firstRow.id);
          }}
        />
      }
    >
      <Trash2 />
      <span className="@max-[20rem]:sr-only">Remove</span>
    </ShortcutButton>
    <ShortcutButton
      label="Clear selection"
      binding={bindingOf("plan.clear")}
      render={
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Clear selection"
          onClick={onClear}
        />
      }
    >
      <X />
    </ShortcutButton>
  </>
);

/** Undo, and what can be added to the plan. */
const AddActions = ({
  isCreatingBasicItem = false,
  disabled = false,
  canUndo,
  onUndo,
  onAddSong,
  onAddBasic,
}: Omit<PlanTabToolbarProps, SelectionProp>) => (
  <>
    <ShortcutButton
      label="Undo"
      binding={bindingOf("plan.undo")}
      render={
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Undo"
          onClick={onUndo}
          disabled={disabled || !canUndo}
        />
      }
    >
      <Undo2 />
    </ShortcutButton>
    <ShortcutButton
      label="Add a header"
      binding={bindingOf("plan.addHeader")}
      render={
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            onAddBasic("header");
          }}
          disabled={disabled || isCreatingBasicItem}
        />
      }
    >
      <Type className="size-4 opacity-70 @min-[16rem]:@max-[22rem]:hidden" />
      <span className="@max-[16rem]:sr-only">Header</span>
    </ShortcutButton>
    <ShortcutButton
      label="Add an item"
      binding={bindingOf("plan.addItem")}
      render={
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            onAddBasic("item");
          }}
          disabled={disabled || isCreatingBasicItem}
        />
      }
    >
      <Plus className="size-4 opacity-70 @min-[16rem]:@max-[22rem]:hidden" />
      <span className="@max-[16rem]:sr-only">Item</span>
    </ShortcutButton>
    <ShortcutButton
      label="Add a song"
      binding={bindingOf("plan.addSong")}
      render={
        <Button
          type="button"
          size="sm"
          onClick={onAddSong}
          disabled={disabled}
        />
      }
    >
      <Music2 className="size-4 @max-[22rem]:hidden" />
      {/* Large text on a phone leaves no room for both words. */}
      <span className="@max-[17rem]:hidden">Add song</span>
      <span className="hidden @max-[17rem]:inline">Song</span>
    </ShortcutButton>
  </>
);

/**
 * Undo and the plan's add actions, floating over the bottom of the run
 * sheet so they stay in reach while scrolling.
 */
export const PlanTabToolbar = ({
  selectedRows,
  serviceTypeId,
  planId,
  onDuplicate,
  onRemove,
  onClear,
  ...addActions
}: PlanTabToolbarProps) => {
  const [firstRow, secondRow] = selectedRows;
  // Removing brings the add buttons back under the pointer, so a double click must not add.
  const isNewPress = useDoubleClickGuard();
  return (
    <div className="@container pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-2 max-md:fixed max-md:bottom-[calc(env(safe-area-inset-bottom)+1rem)]">
      <div
        role="toolbar"
        aria-label="Edit plan"
        data-plan-toolbar
        className="bg-popover text-popover-foreground ring-foreground/5 dark:ring-foreground/10 pointer-events-auto flex items-center gap-1 rounded-full p-1 shadow-lg ring-1 @max-[17rem]:gap-0"
      >
        {firstRow === undefined || secondRow === undefined ? (
          <AddActions
            {...addActions}
            onAddSong={() => {
              if (isNewPress()) {
                addActions.onAddSong();
              }
            }}
            onAddBasic={(kind) => {
              if (isNewPress()) {
                addActions.onAddBasic(kind);
              }
            }}
          />
        ) : (
          <SelectionActions
            selectedRows={selectedRows}
            firstRow={firstRow}
            serviceTypeId={serviceTypeId}
            planId={planId}
            onDuplicate={onDuplicate}
            onRemove={(itemId) => {
              if (isNewPress()) {
                onRemove(itemId);
              }
            }}
            onClear={onClear}
          />
        )}
      </div>
    </div>
  );
};
