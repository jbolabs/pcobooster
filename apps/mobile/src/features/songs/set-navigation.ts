import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { warmUpIdOf } from "@pcobooster/planning-center-models/warm-up";

/** One song of a plan's set, with the chart the plan asks for. */
export interface SetSong {
  readonly itemId: string;
  readonly songId: string;
  readonly title: string;
  readonly arrangementId: string | null;
  /** The chart target of the plan's key, or null for the arrangement's own. */
  readonly target: string | null;
  readonly key: string | null;
}

/** The plan's songs in the order they are played, without the team's own warm-up. */
export const setSongs = (items: readonly PlanItem[]): SetSong[] => {
  const warmUpId = warmUpIdOf(items);
  return items.flatMap((item) =>
    item.song === null || item.id === warmUpId
      ? []
      : [
          {
            itemId: item.id,
            songId: item.song.id,
            title: item.title === "" ? item.song.title : item.title,
            arrangementId: item.arrangement?.id ?? null,
            target: item.key === null ? null : `key-${item.key.id}`,
            key: item.key?.startingKey ?? null,
          },
        ]
  );
};

/**
 * The songs before and after the one on screen. `itemId` names which one when the plan sings a
 * song twice; without it, the song's first place in the set counts.
 */
export const setNeighbors = (
  songs: readonly SetSong[],
  songId: string,
  itemId?: string
): { readonly previous: SetSong | null; readonly next: SetSong | null } => {
  const named = songs.findIndex(
    (song) => song.itemId === itemId && song.songId === songId
  );
  const index =
    named === -1 ? songs.findIndex((song) => song.songId === songId) : named;
  return index === -1
    ? { previous: null, next: null }
    : {
        previous: songs[index - 1] ?? null,
        next: songs[index + 1] ?? null,
      };
};
