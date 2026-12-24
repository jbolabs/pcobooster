/** Marks a row that J, K, and the arrow keys move through. */
export const LIST_ROW_ATTRIBUTE = "data-list-row";
/** Marks the search field that "/" focuses. */
export const PAGE_SEARCH_ATTRIBUTE = "data-page-search";

/** Spread on the element of a row that opens it. */
export const listRowProps = { [LIST_ROW_ATTRIBUTE]: "" } as const;
/** Spread on the page's search input. */
export const pageSearchProps = { [PAGE_SEARCH_ATTRIBUTE]: "" } as const;

/**
 * The row to focus after a step. With no row focused, a step in either
 * direction starts at the first row on screen. Null when there is no row there.
 */
export const steppedRowIndex = ({
  count,
  focused,
  firstOnScreen,
  offset,
}: {
  count: number;
  focused: number | null;
  firstOnScreen: number;
  offset: -1 | 1;
}): number | null => {
  const next = focused === null ? firstOnScreen : focused + offset;
  return next >= 0 && next < count ? next : null;
};
