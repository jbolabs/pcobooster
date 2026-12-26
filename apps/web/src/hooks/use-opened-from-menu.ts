import { useImperativeHandle } from "react";
import type { Ref, RefObject } from "react";

export interface PopoverOpener {
  readonly open: () => void;
}

/** What a popover needs to open from a menu's item, beside the menu's button. */
export interface OpenedFromMenu {
  readonly opener: Ref<PopoverOpener>;
  readonly anchor: RefObject<HTMLElement | null>;
}

/** Lets a menu's item open a popover that has no button of its own. */
export const useOpenedFromMenu = (
  opener: Ref<PopoverOpener> | undefined,
  onOpenChange: (open: boolean) => void
): void => {
  useImperativeHandle(
    opener,
    () => ({
      open: () => {
        onOpenChange(true);
      },
    }),
    [onOpenChange]
  );
};
