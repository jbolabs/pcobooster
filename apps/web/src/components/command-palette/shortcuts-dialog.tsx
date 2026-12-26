import type { RegisterableHotkey } from "@tanstack/react-hotkeys";

import { HotkeyChord } from "@/components/hotkey-chord";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useFeatureEnabled } from "@/hooks/use-feature-enabled";
import {
  usePlanViewActions,
  useSectionActions,
} from "@/hooks/use-palette-actions";
import type { PaletteAction } from "@/hooks/use-palette-actions";
import {
  APP_SHORTCUTS,
  FILE_DIALOG_SHORTCUTS,
  LIST_SHORTCUTS,
  PLAN_BUILDER_SHORTCUTS,
  PRACTICE_SHORTCUTS,
  WEEKS_SHORTCUTS,
} from "@/lib/app-hotkeys";

interface Shortcut {
  readonly id: string;
  readonly label: string;
  readonly binding: RegisterableHotkey;
}

const boundActions = (
  actions: readonly PaletteAction[],
  label: (action: PaletteAction) => string
): readonly Shortcut[] =>
  actions.flatMap((action) =>
    action.binding === undefined
      ? []
      : [{ id: action.id, label: label(action), binding: action.binding }]
  );

const ShortcutGroup = ({
  heading,
  shortcuts,
}: {
  heading: string;
  shortcuts: readonly Shortcut[];
}) =>
  shortcuts.length === 0 ? null : (
    <section className="mb-8 flex break-inside-avoid flex-col gap-3">
      <h3 className="text-sm font-medium">{heading}</h3>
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
    </section>
  );

export const ShortcutsDialog = ({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const practiceEnabled = useFeatureEnabled("practice");
  const sections = boundActions(
    useSectionActions(),
    ({ label }) => `Go to ${label}`
  );
  const views = boundActions(usePlanViewActions(), ({ label }) => label);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
        </DialogHeader>
        <div className="-mx-6 -mb-6 max-h-[calc(100dvh-8rem)] overflow-y-auto overscroll-contain px-6">
          <div className="gap-12 sm:columns-2">
            <ShortcutGroup
              heading="Anywhere"
              shortcuts={[...APP_SHORTCUTS, ...sections]}
            />
            <ShortcutGroup heading="This plan" shortcuts={views} />
            <ShortcutGroup
              heading="Services, People, and Songs"
              shortcuts={Object.values(LIST_SHORTCUTS)}
            />
            <ShortcutGroup heading="Weeks" shortcuts={WEEKS_SHORTCUTS} />
            <ShortcutGroup
              heading="Plan builder"
              shortcuts={PLAN_BUILDER_SHORTCUTS}
            />
            <ShortcutGroup
              heading="Song files"
              shortcuts={FILE_DIALOG_SHORTCUTS}
            />
            <ShortcutGroup
              heading="Practice"
              shortcuts={practiceEnabled ? PRACTICE_SHORTCUTS : []}
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
