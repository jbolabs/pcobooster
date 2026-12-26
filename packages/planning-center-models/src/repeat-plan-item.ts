/** Putting one plan's rows on another plan of the same service, in the same place. */
import { rowsUnder } from "@pcobooster/planning-center-models/plan-sections";
import { normalizeSearchText } from "@pcobooster/planning-center-models/search-text";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

/** What putting the rows on another plan would do there. */
export type RepeatedItem =
  | { readonly kind: "same" }
  | {
      readonly kind: "add";
      /** What the other plan lacks, in order. */
      readonly rows: readonly PlanItem[];
      /** The row they follow, or null to come first. */
      readonly after: PlanItem | null;
    };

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
 * After the row they follow here, or before the one that follows them, whichever the other plan
 * has nearest. At the end of a plan that has none of them. A section goes between two others.
 */
const placeFor = (
  rows: readonly PlanItem[],
  from: readonly PlanItem[],
  there: readonly PlanItem[]
): PlanItem | null => {
  const [first] = rows;
  const along = new Set(rows.slice(1).map(({ id }) => id));
  const here = from.filter(({ id }) => !along.has(id));
  const index = here.findIndex(({ id }) => id === first?.id);
  const isSection = first?.itemType === "header" && along.size > 0;
  const following = (at: number) =>
    there[isSection ? sectionEnd(there, at) : at] ?? null;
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

/** A header or item, unless the other plan has one of that name. A header takes its section. */
export const repeatPlanItem = (
  itemId: string,
  from: readonly PlanItem[],
  to: readonly PlanItem[]
): RepeatedItem => {
  const here = inOrder(from);
  const there = inOrder(to);
  const taken = new Set([itemId, ...rowsUnder(here, itemId)]);
  const rows = here.filter(({ id }) => taken.has(id));
  const index = here.findIndex(({ id }) => id === itemId);
  return indexThere(here, there, index) === -1
    ? { kind: "add", rows, after: placeFor(rows, here, there) }
    : { kind: "same" };
};

/** Whichever of the rows the other plan lacks, together. A song is there in any key. */
export const repeatPlanRows = (
  rowIds: readonly string[],
  from: readonly PlanItem[],
  to: readonly PlanItem[]
): RepeatedItem => {
  const here = inOrder(from);
  const there = inOrder(to);
  const taken = new Set(rowIds);
  const songsThere = new Set(there.map(({ song }) => song?.id));
  const rows = here.filter(
    (item, index) =>
      taken.has(item.id) &&
      (item.song === null
        ? indexThere(here, there, index) === -1
        : !songsThere.has(item.song.id))
  );
  return rows.length === 0
    ? { kind: "same" }
    : { kind: "add", rows, after: placeFor(rows, here, there) };
};
