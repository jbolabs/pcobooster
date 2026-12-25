import { clampPlanItemLength } from "@pcobooster/planning-center-models/plan-item-draft";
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
