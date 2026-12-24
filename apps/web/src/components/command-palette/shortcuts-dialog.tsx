import type { RegisterableHotkey } from "@tanstack/react-hotkeys";

import { HotkeyChord } from "@/components/hotkey-chord";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useFeatureEnabled } from "@/hooks/use-feature-enabled";
import {
  APP_SHORTCUTS,
  FILE_DIALOG_SHORTCUTS,
  PLAN_BUILDER_SHORTCUTS,
  PRACTICE_SHORTCUTS,
} from "@/lib/app-hotkeys";

const ShortcutList = ({
  shortcuts,
}: {
  shortcuts: readonly {
    id: string;
    label: string;
    binding: RegisterableHotkey;
  }[];
}) => (
  <dl className="grid grid-cols-1 gap-3 text-sm">
    {shortcuts.map((shortcut) => (
      <div
        key={shortcut.id}
        className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1"
      >
        <dt className="text-muted-foreground">{shortcut.label}</dt>
        <dd>
          <HotkeyChord id={shortcut.id} binding={shortcut.binding} />
        </dd>
      </div>
    ))}
  </dl>
);

export const ShortcutsDialog = ({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const practiceEnabled = useFeatureEnabled("practice");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Shortcuts</DialogTitle>
          <DialogDescription>
            Keyboard shortcuts available in pcobooster.com.
          </DialogDescription>
        </DialogHeader>
        <ShortcutList shortcuts={APP_SHORTCUTS} />
        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-medium">Plan builder</h3>
          <ShortcutList shortcuts={PLAN_BUILDER_SHORTCUTS} />
        </section>
        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-medium">Song files</h3>
          <ShortcutList shortcuts={FILE_DIALOG_SHORTCUTS} />
        </section>
        {practiceEnabled ? (
          <section className="flex flex-col gap-3">
            <h3 className="text-sm font-medium">Practice</h3>
            <ShortcutList shortcuts={PRACTICE_SHORTCUTS} />
          </section>
        ) : null}
      </DialogContent>
    </Dialog>
  );
};
