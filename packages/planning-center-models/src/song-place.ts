/** Where songs belong when they are added with nobody pointing at a place. */
import { insertPlanItem } from "@pcobooster/planning-center-models/plan-item-order";
import type { PlanInsertion } from "@pcobooster/planning-center-models/plan-item-order";
import { servicePartsOf } from "@pcobooster/planning-center-models/service-parts";
import {
  spareReasonOf,
  sparesOf,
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
  /** The row someone picked to add after. Songs go to their own place once it has left the plan. */
  readonly afterItemId?: string | null;
}

/** "Worship set (4 songs)", but not "Call to worship", "Worship service" or a guest’s "Special songs". */
const FOR_SONGS =
  /(?<!\bspecial )\bsongs?\b|\bhymns?\b|\bpraise\b|\bsinging\b|\bmusic\b|(?<!\bcall to )\bworship\b(?! (?:leader|service|gathering|night))/iu;
/** A header that is only a line, such as "********". */
const HAS_WORDS = /[\p{L}\p{N}]/u;

/**
 * After the last song the service sings. Before it has any, under the first header for songs, as
 * a template leaves them; without one, at the end of the service, ahead of its backups and
 * whatever follows the service.
 */
export const songPlaceOf = (
  items: readonly PlanItem[],
  { times, timeId }: PlacedService
): PlanInsertion => {
  const parts = servicePartsOf(items, times);
  const part = parts?.find(({ time }) => time.id === timeId) ?? parts?.[0];
  const spares = sparesOf(items);
  const warmUpId = warmUpIdOf(items);
  const inService = (
    part?.items ?? items.toSorted((a, b) => a.sequence - b.sequence)
  ).filter(
    (item) =>
      item.servicePosition !== "post" &&
      !spares.has(item.id) &&
      spareReasonOf(item) === null
  );
  const last =
    inService.findLast(
      ({ id, itemType, servicePosition }) =>
        itemType === "song" && servicePosition === "during" && id !== warmUpId
    ) ??
    inService.find(
      ({ itemType, servicePosition, title }) =>
        itemType === "header" &&
        servicePosition === "during" &&
        FOR_SONGS.test(title)
    ) ??
    inService.findLast(
      ({ itemType, title }) => itemType !== "header" || HAS_WORDS.test(title)
    );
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
  const { afterItemId = null } = service;
  let place = placed.some(({ id }) => id === afterItemId)
    ? { afterItemId }
    : songPlaceOf(placed, service);
  for (const song of songs) {
    placed = insertPlanItem(placed, song, place);
    place = { afterItemId: song.id };
  }
  return placed;
};
