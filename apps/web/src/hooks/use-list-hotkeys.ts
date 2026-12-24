import { useHotkey } from "@tanstack/react-hotkeys";

import { LIST_SHORTCUTS } from "@/lib/app-hotkeys";
import {
  LIST_ROW_ATTRIBUTE,
  PAGE_SEARCH_ATTRIBUTE,
  steppedRowIndex,
} from "@/lib/list-navigation";
import { overlayIsOpen } from "@/lib/overlay-open";

const pageSearch = (): HTMLInputElement | null =>
  document.querySelector<HTMLInputElement>(`input[${PAGE_SEARCH_ATTRIBUTE}]`);

/** The rows laid out now; a page can also hold a hidden layout for another width. */
const visibleRows = (): HTMLElement[] =>
  [...document.querySelectorAll<HTMLElement>(`[${LIST_ROW_ATTRIBUTE}]`)].filter(
    (row) => row.getClientRects().length > 0
  );

/** Whether the middle of the row shows, not scrolled past or under a pinned bar. */
const isOnScreen = (row: HTMLElement): boolean => {
  const { left, top, width, height } = row.getBoundingClientRect();
  const shown = document.elementFromPoint(left + width / 2, top + height / 2);
  return row.contains(shown);
};

const focusSearch = () => {
  const search = pageSearch();
  search?.focus();
  search?.select();
};

/** Moves focus one row; focusing a row also starts its prefetch. False at the ends. */
const stepRow = (offset: -1 | 1): boolean => {
  const rows = visibleRows();
  const { activeElement } = document;
  const focused =
    activeElement instanceof HTMLElement ? rows.indexOf(activeElement) : -1;
  const next = steppedRowIndex({
    count: rows.length,
    focused: focused === -1 ? null : focused,
    firstOnScreen: Math.max(0, rows.findIndex(isOnScreen)),
    offset,
  });
  if (next === null) {
    return false;
  }
  rows[next]?.focus();
  return true;
};

const stepFromAnywhere = (offset: -1 | 1) => () => {
  if (!overlayIsOpen()) {
    stepRow(offset);
  }
};

/** Arrows scroll the page and drive other controls, so they step only from a row or the search. */
const arrowDown = (event: KeyboardEvent) => {
  const steps =
    document.activeElement?.matches(
      `[${PAGE_SEARCH_ATTRIBUTE}], [${LIST_ROW_ATTRIBUTE}]`
    ) === true;
  if (steps) {
    event.preventDefault();
    stepRow(1);
  }
};

const arrowUp = (event: KeyboardEvent) => {
  if (document.activeElement?.hasAttribute(LIST_ROW_ATTRIBUTE) !== true) {
    return;
  }
  event.preventDefault();
  if (!stepRow(-1)) {
    focusSearch();
  }
};

/** Leaves the search with its results still filtered, so the page's other keys work. */
const leaveSearch = () => {
  const { activeElement } = document;
  if (
    activeElement instanceof HTMLElement &&
    activeElement.hasAttribute(PAGE_SEARCH_ATTRIBUTE)
  ) {
    activeElement.blur();
  }
};

/** Keys for a page that is one searchable list; Enter opens the focused row. */
export const useListHotkeys = () => {
  useHotkey(LIST_SHORTCUTS.next.binding, stepFromAnywhere(1));
  useHotkey(LIST_SHORTCUTS.previous.binding, stepFromAnywhere(-1));
  useHotkey(LIST_SHORTCUTS.search.binding, () => {
    if (!overlayIsOpen()) {
      focusSearch();
    }
  });
  useHotkey("ArrowDown", arrowDown, {
    ignoreInputs: false,
    preventDefault: false,
  });
  useHotkey("Escape", leaveSearch, {
    ignoreInputs: false,
    preventDefault: false,
    stopPropagation: false,
  });
  useHotkey("ArrowUp", arrowUp, { ignoreInputs: true, preventDefault: false });
};
