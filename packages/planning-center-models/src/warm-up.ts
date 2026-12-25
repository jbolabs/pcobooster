import { spareReasonOf } from "@pcobooster/planning-center-models/spare-items";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

const NAMES_A_WARM_UP = /\bwarm[\s-]?ups?\b/iu;

/**
 * The id of a warm-up kept in the library as a song, which the team runs before the service and
 * nobody sings to the church: a song without a key or any length that opens the order, and is
 * called a warm-up or set apart by a header right after it (one for backups only ends the
 * service). Anything less certain counts as a song still to fill in.
 */
export const warmUpIdOf = (items: readonly PlanItem[]): string | null => {
  const [first, next] = items.toSorted((a, b) => a.sequence - b.sequence);
  return first?.itemType === "song" &&
    first.key === null &&
    (first.length ?? 0) <= 0 &&
    (first.arrangement?.length ?? 0) <= 0 &&
    (NAMES_A_WARM_UP.test(first.title) ||
      (next?.itemType === "header" && spareReasonOf(next) === null))
    ? first.id
    : null;
};
