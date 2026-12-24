import type { RegisterableHotkey } from "@tanstack/react-hotkeys";
import { useHotkey } from "@tanstack/react-hotkeys";

import {
  usePlanViewActions,
  useSectionActions,
} from "@/hooks/use-palette-actions";
import { overlayIsOpen } from "@/lib/overlay-open";

const NavigationHotkey = ({
  binding,
  run,
}: {
  binding: RegisterableHotkey;
  run: () => void;
}) => {
  useHotkey(
    binding,
    () => {
      if (!overlayIsOpen()) {
        run();
      }
    },
    { ignoreInputs: true }
  );
  return null;
};

/** Keys for the app's sections and the open plan's views, wherever focus is outside a field. */
export const NavigationHotkeys = () => {
  const sections = useSectionActions();
  const views = usePlanViewActions();
  return [...sections, ...views].map(({ id, binding, run }) =>
    binding === undefined ? null : (
      <NavigationHotkey key={id} binding={binding} run={run} />
    )
  );
};
