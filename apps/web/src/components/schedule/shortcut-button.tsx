import type { RegisterableHotkey } from "@tanstack/react-hotkeys";
import type { ReactElement, ReactNode } from "react";

import { HotkeyChord } from "@/components/hotkey-chord";
import { HoverLabel } from "@/components/ui/hover-card";

/** A button whose hover label names it and shows its shortcut. */
export const ShortcutButton = ({
  label,
  binding,
  render,
  children,
}: {
  label: string;
  binding: RegisterableHotkey | null;
  render: ReactElement;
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
