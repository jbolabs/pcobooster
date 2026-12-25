import type { PlanItem } from "@pcobooster/planning-center-models/types";

/** Why songs are on a plan without being sung there: in reserve, or for the team to learn. */
export type SpareReason = "Backup" | "To learn";

const IN_RESERVE = /\bback[\s-]?ups?\b|\bscratch\b|\bspares?\b/iu;
const TO_LEARN = /\b(?:to|will) learn\b/iu;

/** Why a header sets what follows it aside; null when it doesn't. */
export const spareReasonOf = ({
  itemType,
  title,
}: Pick<PlanItem, "itemType" | "title">): SpareReason | null => {
  if (itemType !== "header") {
    return null;
  }
  if (IN_RESERVE.test(title)) {
    return "Backup";
  }
  return TO_LEARN.test(title) ? "To learn" : null;
};

/**
 * The items the service doesn't plan on, by id: those under a header such as "Backup", "Scratch"
 * or "New songs we will learn". They still need a key and a chart, but no time is planned for them.
 */
export const sparesOf = (
  items: readonly Pick<PlanItem, "id" | "itemType" | "sequence" | "title">[]
): ReadonlyMap<string, SpareReason> => {
  const spares = new Map<string, SpareReason>();
  let reason: SpareReason | null = null;
  for (const item of items.toSorted((a, b) => a.sequence - b.sequence)) {
    if (item.itemType === "header") {
      reason = spareReasonOf(item);
    } else if (reason !== null) {
      spares.set(item.id, reason);
    }
  }
  return spares;
};

export interface SpareSongs<Song> {
  readonly reason: SpareReason;
  readonly songs: readonly Song[];
}

/** Songs that are set aside, under what they are there for. */
export const groupSpares = <Song extends { readonly id: string }>(
  songs: readonly Song[],
  spares: ReadonlyMap<string, SpareReason>
): SpareSongs<Song>[] =>
  (["Backup", "To learn"] as const)
    .map((reason) => ({
      reason,
      songs: songs.filter(({ id }) => spares.get(id) === reason),
    }))
    .filter((group) => group.songs.length > 0);
