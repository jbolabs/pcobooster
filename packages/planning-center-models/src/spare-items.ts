import type { PlanItem } from "@pcobooster/planning-center-models/types";

const KEPT_ASIDE = /\bback[\s-]?ups?\b|\bscratch\b|\bspares?\b/iu;

/** Whether a header sets what follows it aside. */
export const isSpareHeader = ({
  itemType,
  title,
}: Pick<PlanItem, "itemType" | "title">): boolean =>
  itemType === "header" && KEPT_ASIDE.test(title);

/**
 * The ids of items kept in the order in case they are needed, under a header such as "Backup" or
 * "Scratch". They still need a key and a chart, but no time is planned for them.
 */
export const spareIdsOf = (items: readonly PlanItem[]): ReadonlySet<string> => {
  const spares = new Set<string>();
  let isAside = false;
  for (const item of items.toSorted((a, b) => a.sequence - b.sequence)) {
    if (item.itemType === "header") {
      isAside = isSpareHeader(item);
    } else if (isAside) {
      spares.add(item.id);
    }
  }
  return spares;
};
