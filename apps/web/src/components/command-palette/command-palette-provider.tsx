import { useHotkey } from "@tanstack/react-hotkeys";
import type { ReactNode } from "react";
import { useCallback, useMemo, useState } from "react";

import { useAccessReview } from "@/components/access/access-review";
import { CommandPalette } from "@/components/command-palette/command-palette";
import { CommandPaletteContext } from "@/components/command-palette/command-palette-context";
import { ShortcutsDialog } from "@/components/command-palette/shortcuts-dialog";
import {
  COMMAND_PALETTE_HOTKEY,
  SHORTCUTS_PALETTE_HOTKEY,
} from "@/lib/app-hotkeys";

/** A dialog on screen owns the keyboard; the palette never opens over one. */
const dialogIsOpen = (): boolean =>
  document.querySelector(
    '[data-slot="dialog-content"], [data-slot="drawer-content"]'
  ) !== null;

export const CommandPaletteProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const { noServicesAccess } = useAccessReview();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const openPalette = useCallback(() => {
    setPaletteOpen(true);
  }, []);
  const openShortcuts = useCallback(() => {
    setShortcutsOpen(true);
  }, []);
  const value = useMemo(
    () => ({ openPalette, openShortcuts }),
    [openPalette, openShortcuts]
  );

  useHotkey(
    COMMAND_PALETTE_HOTKEY,
    () => {
      if (paletteOpen) {
        setPaletteOpen(false);
      } else if (!dialogIsOpen()) {
        setPaletteOpen(true);
      }
    },
    { ignoreInputs: false, enabled: !noServicesAccess }
  );
  useHotkey(SHORTCUTS_PALETTE_HOTKEY, openShortcuts, { ignoreInputs: true });

  return (
    <CommandPaletteContext value={value}>
      {children}
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
    </CommandPaletteContext>
  );
};
