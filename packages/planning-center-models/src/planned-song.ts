/** The song in a plan's item, and putting another in its place. */
import { planItemArrangementOf } from "@pcobooster/planning-center-models/plan-item-order";
import type {
  PlanItem,
  PlanItemSong,
  SongCatalogEntry,
  SongOptionSet,
} from "@pcobooster/planning-center-models/types";

/** Everything an item takes from its song. Its place, notes and leader are its own. */
export interface PlannedSong extends Pick<
  PlanItem,
  | "title"
  | "arrangement"
  | "key"
  | "layout"
  | "length"
  | "customArrangementSequence"
> {
  song: PlanItemSong;
}

export const plannedSongOf = ({
  title,
  song,
  arrangement,
  key,
  layout,
  length,
  customArrangementSequence,
}: PlanItem): PlannedSong | null =>
  song === null
    ? null
    : {
        title,
        song,
        arrangement,
        key,
        layout,
        length,
        customArrangementSequence,
      };

/**
 * A song as it was last used. Without its options only the song is known, and saving it
 * finds the rest.
 */
export const suggestedPlannedSong = (
  song: SongCatalogEntry,
  options: SongOptionSet | null
): PlannedSong => {
  const arrangement = options?.arrangements.find(
    ({ id }) => id === options.suggestedArrangementId
  );
  return {
    title: options?.song.title ?? song.title,
    song: {
      id: song.id,
      title: song.title,
      author: song.author,
      themes: song.themes,
      lastScheduledAt: song.lastScheduledAt,
    },
    arrangement:
      arrangement === undefined ? null : planItemArrangementOf(arrangement),
    key:
      arrangement?.keys.find(({ id }) => id === options?.suggestedKeyId) ??
      null,
    layout:
      options?.layouts.find(({ id }) => id === options.suggestedLayoutId) ??
      null,
    length: arrangement?.length ?? null,
    customArrangementSequence: [],
  };
};
