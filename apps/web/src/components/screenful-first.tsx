import { useDeferredValue } from "react";
import type { ReactNode } from "react";

/**
 * Renders the first `count` items, enough to fill the screen, then the rest right after they
 * paint. A church with dozens of teams would otherwise hold the press that opened the screen
 * until every one had rendered. Later changes to the list render at once.
 */
export const ScreenfulFirst = <Item,>({
  items,
  count,
  whole = false,
  children,
}: {
  items: readonly Item[];
  count: number;
  /** Render everything at once, for a list the page scrolls back into on a return to it. */
  whole?: boolean;
  children: (item: Item, index: number) => ReactNode;
}): ReactNode => {
  const showAll = useDeferredValue(true, whole);
  return (showAll ? items : items.slice(0, count)).map(children);
};
