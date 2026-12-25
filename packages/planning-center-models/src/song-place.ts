/** Where songs belong when they are added with nobody pointing at a place. */
import { insertPlanItem } from "@pcobooster/planning-center-models/plan-item-order";
import type { PlanInsertion } from "@pcobooster/planning-center-models/plan-item-order";
import { servicePartsOf } from "@pcobooster/planning-center-models/service-parts";
import {
  isSpareHeader,
  spareIdsOf,
} from "@pcobooster/planning-center-models/spare-items";
import type {
  PlanItem,
  PlanTime,
} from "@pcobooster/planning-center-models/types";
import { warmUpIdOf } from "@pcobooster/planning-center-models/warm-up";

export interface PlacedService {
  readonly times: readonly PlanTime[];
  /** Which service, when the order holds several; the first one when not chosen. */
  readonly timeId: string | null;
}

/**
 * After the last song the service sings. Before it has any, at the end of the service, ahead of
 * its backups and whatever follows the service.
 */
export const songPlaceOf = (
  items: readonly PlanItem[],
  { times, timeId }: PlacedService
): PlanInsertion => {
  const parts = servicePartsOf(items, times);
  const part = parts?.find(({ time }) => time.id === timeId) ?? parts?.[0];
  const spareIds = spareIdsOf(items);
  const warmUpId = warmUpIdOf(items);
  const inService = (
    part?.items ?? items.toSorted((a, b) => a.sequence - b.sequence)
  ).filter(
    (item) =>
      item.servicePosition !== "post" &&
      !spareIds.has(item.id) &&
      !isSpareHeader(item)
  );
  const last =
    inService.findLast(
      ({ id, itemType, servicePosition }) =>
        itemType === "song" && servicePosition === "during" && id !== warmUpId
    ) ?? inService.at(-1);
  return { afterItemId: last?.id ?? null };
};

/** Where a song goes when it is added to the whole order with no row picked: after its last song. */
export const songPlaceInOrder = (
  items: readonly PlanItem[]
): PlanInsertion | undefined =>
  items.length === 0
    ? undefined
    : songPlaceOf(items, { times: [], timeId: null });

/** The plan with the songs added in the order given, where they will be sung. */
export const withSongsPlaced = (
  items: readonly PlanItem[],
  songs: readonly PlanItem[],
  service: PlacedService
): PlanItem[] => {
  let placed = items.toSorted((a, b) => a.sequence - b.sequence);
  let place = songPlaceOf(placed, service);
  for (const song of songs) {
    placed = insertPlanItem(placed, song, place);
    place = { afterItemId: song.id };
  }
  return placed;
};
