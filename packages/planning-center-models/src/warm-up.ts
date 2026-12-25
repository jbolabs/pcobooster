import { isSpareHeader } from "@pcobooster/planning-center-models/spare-items";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

/**
 * The id of a warm-up kept in the library as a song, which the team runs before the service and
 * nobody sings to the church: a song without a key or any length that opens the order, set apart
 * by a header right after it (one for backups only ends the service). Anything less certain counts as a song still to fill in.
 */
export const warmUpIdOf = (items: readonly PlanItem[]): string | null => {
  const [first, next] = items.toSorted((a, b) => a.sequence - b.sequence);
  return first?.itemType === "song" &&
    next?.itemType === "header" &&
    !isSpareHeader(next) &&
    first.key === null &&
    (first.length ?? 0) <= 0 &&
    (first.arrangement?.length ?? 0) <= 0
    ? first.id
    : null;
};
