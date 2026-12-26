/** Rearranging a run sheet by its headers. */
import type { PlanItem } from "@pcobooster/planning-center-models/types";

const sectionsOf = (items: readonly PlanItem[]): PlanItem[][] => {
  const sections: PlanItem[][] = [];
  for (const item of items) {
    const section = sections.at(-1);
    if (section === undefined || item.itemType === "header") {
      sections.push([item]);
    } else {
      section.push(item);
    }
  }
  return sections;
};

/** The rows that move with a header: those under it, up to the next header. */
export const rowsUnder = (
  items: readonly PlanItem[],
  itemId: string
): string[] =>
  (
    sectionsOf(items).find(
      ([first]) => first?.id === itemId && first.itemType === "header"
    ) ?? []
  )
    .slice(1)
    .map(({ id }) => id);

/**
 * The rows a section can be dropped on without splitting another: the headers before it, and
 * the last row of each section after it. What comes before the first header stays on top.
 */
export const sectionDropTargets = (
  items: readonly PlanItem[],
  headerId: string
): Set<string> => {
  const sections = sectionsOf(items);
  const from = sections.findIndex(([first]) => first?.id === headerId);
  return new Set(
    sections.flatMap((section, index) => {
      const edge = index > from ? section.at(-1) : section[0];
      return edge === undefined || (index < from && edge.itemType !== "header")
        ? []
        : [edge.id];
    })
  );
};

/** Moves a header and the rows under it to a drop target: before one above, after one below. */
export const movePlanSection = (
  items: PlanItem[],
  headerId: string,
  targetId: string
): PlanItem[] => {
  const moving = new Set([headerId, ...rowsUnder(items, headerId)]);
  const from = items.findIndex(({ id }) => id === headerId);
  const target = items.findIndex(({ id }) => id === targetId);
  if (from === -1 || target === -1 || moving.has(targetId)) {
    return items;
  }
  const others = items.filter(({ id }) => !moving.has(id));
  const place =
    others.findIndex(({ id }) => id === targetId) + (target > from ? 1 : 0);
  return others
    .toSpliced(place, 0, ...items.filter(({ id }) => moving.has(id)))
    .map((item, index) => ({ ...item, sequence: index + 1 }));
};
