/** How often each song comes around at one service type: songs against the services they were in. */
import { keyLabelOf } from "@pcobooster/planning-center-models/plan-overview";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { warmUpIdOf } from "@pcobooster/planning-center-models/warm-up";

/** One service and its run sheet. */
export interface RotationService {
  readonly sortDate: Date;
  readonly items: readonly PlanItem[];
}

export interface RotationRow {
  readonly songId: string;
  readonly title: string;
  /** The arrangement its latest service used. */
  readonly arrangementId: string | null;
  /** Services already held that had the song, however many times each. */
  readonly playedCount: number;
  readonly lastPlayed: Date | null;
  readonly nextPlanned: Date | null;
  /** Its keys at each service, in service order: null without the song, empty without a key. */
  readonly cells: readonly (readonly string[] | null)[];
}

interface SongUse {
  readonly title: string;
  readonly arrangementId: string | null;
  readonly keys: readonly string[];
}

const songUses = (items: readonly PlanItem[]): Map<string, SongUse> => {
  const uses = new Map<string, SongUse>();
  const warmUpId = warmUpIdOf(items);
  for (const { id, song, arrangement, key } of items) {
    if (song !== null && id !== warmUpId) {
      const known = uses.get(song.id);
      const label = keyLabelOf(key);
      const keys = known?.keys ?? [];
      uses.set(song.id, {
        title: song.title,
        arrangementId: known?.arrangementId ?? arrangement?.id ?? null,
        keys: label === null || keys.includes(label) ? keys : [...keys, label],
      });
    }
  }
  return uses;
};

/**
 * One row per song, most played first, then most recently played. Services come latest first,
 * and `upcomingCount` of them, at the front, are still ahead.
 */
export const buildSongRotation = (
  services: readonly RotationService[],
  upcomingCount: number
): RotationRow[] => {
  const usesByService = services.map(({ items }) => songUses(items));
  const songIds = new Set(usesByService.flatMap((uses) => [...uses.keys()]));
  return [...songIds]
    .map((songId): RotationRow => {
      const uses = usesByService.map((service) => service.get(songId));
      const latest = uses.find((use) => use !== undefined);
      const dates = services.flatMap(({ sortDate }, index) =>
        uses[index] === undefined
          ? []
          : [{ sortDate, isPlayed: index >= upcomingCount }]
      );
      const played = dates.filter(({ isPlayed }) => isPlayed);
      const planned = dates.filter(({ isPlayed }) => !isPlayed);
      return {
        songId,
        title: latest?.title ?? "",
        arrangementId: latest?.arrangementId ?? null,
        playedCount: played.length,
        lastPlayed: played[0]?.sortDate ?? null,
        nextPlanned: planned.at(-1)?.sortDate ?? null,
        cells: uses.map((use) => use?.keys ?? null),
      };
    })
    .toSorted(
      (a, b) =>
        b.playedCount - a.playedCount ||
        (b.lastPlayed?.getTime() ?? 0) - (a.lastPlayed?.getTime() ?? 0) ||
        a.title.localeCompare(b.title)
    );
};
