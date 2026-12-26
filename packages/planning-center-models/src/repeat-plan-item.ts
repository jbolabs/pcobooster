/** Putting one plan's header or item on another plan of the same service, in the same place. */
import { normalizeSearchText } from "@pcobooster/planning-center-models/search-text";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

/** What putting the item on another plan would do there. */
export type RepeatedItem =
  | { readonly kind: "same" }
  /** `after` is the row it follows, or null to come first. */
  | { readonly kind: "add"; readonly after: PlanItem | null };

/** What an item is called, by which two plans' orders are matched. Songs change every week. */
const nameOf = ({ itemType, title }: PlanItem): string | null => {
  const name = normalizeSearchText(title);
  return itemType === "song" || name === ""
    ? null
    : JSON.stringify([itemType, name]);
};

const inOrder = (items: readonly PlanItem[]) =>
  items.toSorted((a, b) => a.sequence - b.sequence);

/** The item's index on the other plan: the second "Welcome" here is the second one there. */
const indexThere = (
  here: readonly PlanItem[],
  there: readonly PlanItem[],
  index: number
): number => {
  const item = here[index];
  const name = item === undefined ? null : nameOf(item);
  if (name === null) {
    return -1;
  }
  const nth = here
    .slice(0, index)
    .filter((other) => nameOf(other) === name).length;
  return (
    there.flatMap((other, at) => (nameOf(other) === name ? [at] : []))[nth] ??
    -1
  );
};

/** The last row of the section the one at `index` is in, so nothing put after it splits one. */
const sectionEnd = (items: readonly PlanItem[], index: number): number => {
  const next = items.findIndex(
    ({ itemType }, at) => at > index && itemType === "header"
  );
  return next === -1 ? items.length - 1 : next - 1;
};

/**
 * After the row it follows here, or before the one that follows it, whichever the other plan has
 * nearest. At the end of a plan that has none of them. A header that takes the rows `along` goes
 * between two sections.
 */
export const repeatPlanItem = (
  itemId: string,
  from: readonly PlanItem[],
  to: readonly PlanItem[],
  along: readonly string[] = []
): RepeatedItem => {
  const taken = new Set(along);
  const here = inOrder(from).filter(({ id }) => !taken.has(id));
  const there = inOrder(to);
  const index = here.findIndex(({ id }) => id === itemId);
  if (indexThere(here, there, index) !== -1) {
    return { kind: "same" };
  }
  const following = (at: number): RepeatedItem => ({
    kind: "add",
    after: there[along.length === 0 ? at : sectionEnd(there, at)] ?? null,
  });
  for (let away = 1; away < here.length; away += 1) {
    const before = indexThere(here, there, index - away);
    if (before !== -1) {
      return following(before);
    }
    const after = indexThere(here, there, index + away);
    if (after !== -1) {
      return following(after - 1);
    }
  }
  return following(there.length - 1);
};
