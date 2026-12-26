/** What a plan's rows say, without what Planning Center or a template adds around the words. */
import type { PlanItem } from "@pcobooster/planning-center-models/types";

/** Planning Center names a song's first arrangement "Default Arrangement", which says nothing. */
export const arrangementLabelOf = (item: {
  readonly arrangement: { readonly name: string } | null;
}): string => {
  const name = item.arrangement?.name.trim() ?? "";
  return /^default(?: arrangement)?$/iu.test(name) ? "" : name;
};

const DRAWN_AROUND =
  /^[\s*=~_•\u2013\u2014-]{2,}|[\s*=~_•\u2013\u2014-]{2,}$/gu;

/**
 * "MORNING SERVICE" for "*** MORNING SERVICE ***": churches draw lines around a header to make it
 * stand out in Planning Center, and rows here already do. A header that is only a line stays.
 */
export const headerLabel = (title: string): string =>
  title.replaceAll(DRAWN_AROUND, "").trim() || title.trim();

/** A row's title, never blank. */
export const planItemTitle = (
  item: Pick<PlanItem, "itemType" | "title">
): string =>
  (item.itemType === "header" ? headerLabel(item.title) : item.title) ||
  "Untitled item";
