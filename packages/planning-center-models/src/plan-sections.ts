/** Rearranging a run sheet several rows at a time. */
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

/** The rows from one to the other, both included; none when either has left the plan. */
export const rowsBetween = (
  items: readonly PlanItem[],
  oneId: string | null,
  otherId: string | null
): string[] => {
  const one = items.findIndex(({ id }) => id === oneId);
  const other = items.findIndex(({ id }) => id === otherId);
  return one === -1 || other === -1
    ? []
    : items
        .slice(Math.min(one, other), Math.max(one, other) + 1)
        .map(({ id }) => id);
};

/** Moves a row and those going along to a drop target: before one above, after one below. */
export const movePlanRows = (
  items: PlanItem[],
  itemId: string,
  along: readonly string[],
  targetId: string
): PlanItem[] => {
  const moving = new Set([itemId, ...along]);
  const from = items.findIndex(({ id }) => id === itemId);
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

/** Moves neighboring rows one place up or down together. */
export const shiftPlanRows = (
  items: PlanItem[],
  rowIds: readonly string[],
  offset: -1 | 1
): PlanItem[] => {
  const [first, ...along] = rowIds;
  const edge = offset === 1 ? rowIds.at(-1) : first;
  const next = items[items.findIndex(({ id }) => id === edge) + offset];
  return first === undefined || next === undefined
    ? items
    : movePlanRows(items, first, along, next.id);
};
