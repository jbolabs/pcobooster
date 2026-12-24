/**
 * What a run sheet says beyond the order: each team's notes on an item, and how long items
 * really ran when Services LIVE recorded them.
 */
import { formatDuration } from "@pcobooster/planning-center-models/plan-overview";
import type {
  PlanItem,
  PlanItemNote,
} from "@pcobooster/planning-center-models/types";

/** The note categories this plan uses, in the order they first appear. */
export const noteCategories = (items: readonly PlanItem[]): string[] => [
  ...new Set(
    items.flatMap((item) => (item.notes ?? []).map((note) => note.category))
  ),
];

/** An item's notes, or only one team's; null shows them all. */
export const notesFor = (
  item: PlanItem,
  category: string | null
): readonly PlanItemNote[] =>
  (item.notes ?? []).filter(
    (note) => category === null || note.category === category
  );

/** The item with one team's note set, or without it when the text is empty. */
export const withNote = (
  item: PlanItem,
  { id, category, content }: PlanItemNote
): PlanItem => {
  const notes = item.notes ?? [];
  const isTeams = (note: PlanItemNote) => note.category === category;
  if (content === "") {
    return { ...item, notes: notes.filter((note) => !isTeams(note)) };
  }
  return {
    ...item,
    notes: notes.some(isTeams)
      ? notes.map((note) => (isTeams(note) ? { ...note, content } : note))
      : [...notes, { id, category, content }],
  };
};

/** How long the item ran, averaged over the plan's services; null when LIVE didn't record it. */
export const ranLength = (item: PlanItem): number | null => {
  const lengths = item.liveLengths ?? [];
  return lengths.length === 0
    ? null
    : Math.round(
        lengths.reduce((sum, length) => sum + length, 0) / lengths.length
      );
};

/** The same song, whatever it's called this week; anything else goes by its title. */
const isSameItem = (a: PlanItem, b: PlanItem): boolean => {
  if (a.song !== null || b.song !== null) {
    return a.song?.id === b.song?.id;
  }
  const title = a.title.trim().toLowerCase();
  return (
    title !== "" &&
    a.itemType === b.itemType &&
    title === b.title.trim().toLowerCase()
  );
};

const LENGTH_STEP_SECONDS = 5;

/**
 * How long an item usually runs, from the plans it was in before, to the nearest five seconds.
 * Null when LIVE never recorded it there.
 */
export const usualLength = (
  item: PlanItem,
  pastPlans: readonly (readonly PlanItem[])[]
): number | null => {
  const lengths = pastPlans.flatMap((items) =>
    items.flatMap((past) =>
      isSameItem(past, item) ? (past.liveLengths ?? []) : []
    )
  );
  if (lengths.length === 0) {
    return null;
  }
  const average =
    lengths.reduce((sum, length) => sum + length, 0) / lengths.length;
  return Math.round(average / LENGTH_STEP_SECONDS) * LENGTH_STEP_SECONDS;
};

/** Each time the item ran: "4:10 and 4:32"; null when LIVE didn't record it. */
export const ranLabel = (item: PlanItem): string | null => {
  const labels = (item.liveLengths ?? []).flatMap(
    (length) => formatDuration(length) ?? []
  );
  return labels.length === 0 ? null : labels.join(" and ");
};

/**
 * How long the service itself ran. Null unless LIVE recorded every item with a planned length,
 * because a total missing an item would read as a service that ran short.
 */
export const serviceRanLength = (items: readonly PlanItem[]): number | null => {
  let total = 0;
  for (const item of items) {
    if (item.itemType === "header" || item.servicePosition !== "during") {
      continue;
    }
    const ran = ranLength(item);
    if (ran === null && (item.length ?? 0) > 0) {
      return null;
    }
    total += ran ?? 0;
  }
  return total === 0 ? null : total;
};
