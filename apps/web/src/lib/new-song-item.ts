import { clampPlanItemLength } from "@pcobooster/planning-center-models/plan-item-draft";
import type { SungItem } from "@pcobooster/planning-center-models/recent-sets";
import type {
  SongCatalogEntry,
  SongOptionSet,
} from "@pcobooster/planning-center-models/types";

/** A song new to a plan, with the arrangement, key and length it was last used with. */
export const newSongItem = (
  song: SongCatalogEntry,
  options: SongOptionSet | null
) => {
  const arrangement = options?.arrangements.find(
    ({ id }) => id === options.suggestedArrangementId
  );
  const length = arrangement?.length ?? null;
  return {
    title: options?.song.title ?? song.title,
    songId: song.id,
    arrangementId: options?.suggestedArrangementId ?? undefined,
    keyId: options?.suggestedKeyId ?? undefined,
    selectedLayoutId: options?.suggestedLayoutId ?? undefined,
    length: length === null ? undefined : clampPlanItemLength(length),
  };
};

/**
 * A song as an earlier set had it. Null when its arrangement is archived or was never chosen, so
 * it is better added as new.
 */
export const songItemAgain = ({
  title,
  song,
  arrangement,
  key,
  layout,
  length,
}: SungItem) =>
  arrangement === null || arrangement.archivedAt !== null
    ? null
    : {
        title,
        songId: song.id,
        arrangementId: arrangement.id,
        keyId: key?.id,
        selectedLayoutId: layout?.id,
        length: length === null ? undefined : clampPlanItemLength(length),
      };

/** A song leaving one plan for another, just as it was there: its details and section order too. */
export const movedSongItem = ({
  title,
  description,
  htmlDetails,
  song,
  arrangement,
  key,
  layout,
  length,
  customArrangementSequence,
}: SungItem) => ({
  title,
  description,
  htmlDetails,
  songId: song.id,
  arrangementId: arrangement?.id ?? null,
  keyId: key?.id ?? null,
  selectedLayoutId: layout?.id ?? null,
  length: length === null ? null : clampPlanItemLength(length),
  customArrangementSequence,
});
