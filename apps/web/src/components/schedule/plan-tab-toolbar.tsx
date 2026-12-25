import type { RegisterableHotkey } from "@tanstack/react-hotkeys";
import { Music2, Plus, Type, Undo2 } from "lucide-react";
import type { ReactNode } from "react";

import { HotkeyChord } from "@/components/hotkey-chord";
import { Button } from "@/components/ui/button";
import { HoverLabel } from "@/components/ui/hover-card";
import { PLAN_BUILDER_SHORTCUTS } from "@/lib/app-hotkeys";

interface PlanTabToolbarProps {
  isCreatingBasicItem?: boolean;
  disabled?: boolean;
  canUndo: boolean;
  onUndo: () => void;
  onAddSong: () => void;
  onAddBasic: (kind: "header" | "item") => void;
}

const bindingOf = (
  id: "plan.addSong" | "plan.addHeader" | "plan.addItem" | "plan.undo"
) => PLAN_BUILDER_SHORTCUTS.find((entry) => entry.id === id)?.binding ?? null;

/** A toolbar button whose hover label names it and shows its shortcut. */
const ShortcutButton = ({
  label,
  binding,
  render,
  children,
}: {
  label: string;
  binding: RegisterableHotkey | null;
  render: React.ReactElement;
  children: ReactNode;
}) => (
  <HoverLabel
    label={
      <span className="inline-flex items-center gap-2">
        {label}
        {binding === null ? null : <HotkeyChord binding={binding} id={label} />}
      </span>
    }
    trigger={render}
  >
    {children}
  </HoverLabel>
);

/**
 * Undo and the plan's add actions, floating over the bottom of the run
 * sheet so they stay in reach while scrolling.
 */
export const PlanTabToolbar = ({
  isCreatingBasicItem = false,
  disabled = false,
  canUndo,
  onUndo,
  onAddSong,
  onAddBasic,
}: PlanTabToolbarProps) => (
  <div className="@container pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-2 max-md:fixed max-md:bottom-[calc(env(safe-area-inset-bottom)+1rem)]">
    <div
      role="toolbar"
      aria-label="Edit plan"
      data-plan-toolbar
      className="bg-popover text-popover-foreground ring-foreground/5 dark:ring-foreground/10 pointer-events-auto flex items-center gap-1 rounded-full p-1 shadow-lg ring-1 @max-[17rem]:gap-0"
    >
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
    </div>
  </div>
);
