/** What a past plan really sang, and at which of its services: being listed on it isn't enough. */
import {
  halfNamedIn,
  halfStartingAt,
} from "@pcobooster/planning-center-models/service-parts";
import type { HalfOfDay } from "@pcobooster/planning-center-models/service-parts";
import { sparesOf } from "@pcobooster/planning-center-models/spare-items";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

/** A song in a past plan's order; one sung at both services is there twice. */
export interface PastSong {
  readonly songId: string;
  /** Null when the order is one service, or doesn't say which. */
  readonly half: HalfOfDay | null;
}

/**
 * The songs a plan's order had, by plan id. Undefined until the order is read, and null when it
 * can't be.
 */
export type PastOrderOf = (
  planId: string
) => readonly PastSong[] | null | undefined;

interface OrderRow extends Pick<
  PlanItem,
  "id" | "itemType" | "sequence" | "title"
> {
  /** Null for anything but a song from the library. */
  readonly songId: string | null;
}

/**
 * The order's songs without the ones in reserve. Only an order with a header for a morning and one
 * for an evening is split between them; what comes before the first header belongs to the first.
 */
export const pastSongsOf = (rows: readonly OrderRow[]): PastSong[] => {
  const spares = sparesOf(rows);
  const ordered = rows
    .toSorted((a, b) => a.sequence - b.sequence)
    .map((row) => ({
      ...row,
      starts: row.itemType === "header" ? halfStartingAt(row.title) : null,
    }));
  const named = ordered.flatMap(({ starts }) => starts ?? []);
  const isSplit = new Set(named).size === 2;
  let half = isSplit ? (named[0] ?? null) : null;
  const songs: PastSong[] = [];
  for (const { id, songId, starts } of ordered) {
    if (isSplit && starts !== null) {
      half = starts;
    }
    if (songId !== null && !spares.has(id)) {
      songs.push({ songId, half });
    }
  }
  return songs;
};

interface Seat {
  readonly planId: string;
  readonly teamName: string;
  readonly positionName: string;
}

/** "Drums-AM Only" is for the morning; "Drums" may be for either service. */
const halfOfSeat = ({ positionName, teamName }: Seat): HalfOfDay | null =>
  halfNamedIn(positionName) ?? halfNamedIn(teamName);

interface Play {
  readonly planId: string | null;
  readonly sortDate: Date;
}

/**
 * The newest of a song's plays that someone in these seats was there for, at their own service.
 * `play` is null when there is none. Null when an order that decides it isn't known: asking for it
 * through `orderOf` is how a caller learns which one to read next, so older ones are never read.
 */
export const lastPlayedBy = <SongPlay extends Play>(
  songId: string,
  plays: readonly SongPlay[],
  seats: readonly Seat[],
  orderOf: PastOrderOf
): { readonly play: SongPlay | null } | null => {
  for (const play of plays.toSorted(
    (a, b) => b.sortDate.getTime() - a.sortDate.getTime()
  )) {
    const own = seats.filter(({ planId }) => planId === play.planId);
    if (own.length === 0) {
      continue;
    }
    const order = play.planId === null ? null : orderOf(play.planId);
    if (order === undefined || order === null) {
      return null;
    }
    const halves = order.flatMap((song) =>
      song.songId === songId ? [song.half] : []
    );
    const wasThere = own.some((seat) => {
      const half = halfOfSeat(seat);
      return halves.some(
        (sung) => half === null || sung === null || sung === half
      );
    });
    if (wasThere) {
      return { play };
    }
  }
  return { play: null };
};
