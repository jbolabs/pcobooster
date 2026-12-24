import { useHotkey } from "@tanstack/react-hotkeys";
import type { ReactNode } from "react";
import { lazy, Suspense, useCallback, useMemo, useState } from "react";

import { useAccessReview } from "@/components/access/access-review";
import { CommandPalette } from "@/components/command-palette/command-palette";
import { CommandPaletteContext } from "@/components/command-palette/command-palette-context";
import { NavigationHotkeys } from "@/components/command-palette/navigation-hotkeys";
import { ShortcutsDialog } from "@/components/command-palette/shortcuts-dialog";
import {
  COMMAND_PALETTE_HOTKEY,
  SHORTCUTS_PALETTE_HOTKEY,
} from "@/lib/app-hotkeys";
import { overlayIsOpen } from "@/lib/overlay-open";

// Few visits add a plan from here, so its form stays out of the first download.
const PaletteNewPlan = lazy(
  async () => await import("@/components/command-palette/palette-new-plan")
);

export const CommandPaletteProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const { noServicesAccess } = useAccessReview();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [newPlan, setNewPlan] = useState({ mounted: false, open: false });
  const openPalette = useCallback(() => {
    setPaletteOpen(true);
  }, []);
  const openShortcuts = useCallback(() => {
    setShortcutsOpen(true);
  }, []);
  const openNewPlan = useCallback(() => {
    setNewPlan({ mounted: true, open: true });
  }, []);
  const value = useMemo(
    () => ({ openPalette, openShortcuts, openNewPlan }),
    [openPalette, openShortcuts, openNewPlan]
  );

  useHotkey(
    COMMAND_PALETTE_HOTKEY,
    () => {
      if (paletteOpen) {
        setPaletteOpen(false);
      } else if (!overlayIsOpen()) {
        setPaletteOpen(true);
      }
    },
    { ignoreInputs: false, enabled: !noServicesAccess }
  );
  useHotkey(SHORTCUTS_PALETTE_HOTKEY, openShortcuts, { ignoreInputs: true });

  return (
    <CommandPaletteContext value={value}>
      {children}
      {noServicesAccess ? null : <NavigationHotkeys />}
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      {newPlan.mounted ? (
        <Suspense>
          <PaletteNewPlan
            open={newPlan.open}
            onOpenChange={(open) => {
              setNewPlan({ mounted: true, open });
            }}
          />
        </Suspense>
      ) : null}
    </CommandPaletteContext>
  );
};
