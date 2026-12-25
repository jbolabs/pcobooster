/** Which of a plan's songs someone who could step in has done, as far as Planning Center knows. */
import { playsMusic } from "@pcobooster/planning-center-models/musicians";
import { lastPlayedBy } from "@pcobooster/planning-center-models/past-songs";
import type { PastOrderOf } from "@pcobooster/planning-center-models/past-songs";
import {
  mayLeadSongs,
  songsToLead,
} from "@pcobooster/planning-center-models/plan-leaders";
import {
  learnedSongs,
  plansBefore,
} from "@pcobooster/planning-center-models/song-newcomers";
import type {
  PastSeat,
  SongPast,
} from "@pcobooster/planning-center-models/song-newcomers";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

/** Whether knowing the songs matters for whoever takes the position. */
export const needsSongs = (positionName: string, teamName: string): boolean =>
  playsMusic(positionName, teamName) || mayLeadSongs(positionName, teamName);

export interface SongDone {
  readonly songId: string;
  readonly title: string;
  /** When they last played, sang or led at a service with it in the past year. */
  readonly last: Date | null;
}

/** The plans before today that list each song; the same for everyone who could step in. */
export interface SongsSung {
  readonly songId: string;
  readonly title: string;
  readonly plans: ReadonlyMap<string, Date>;
}

/**
 * The plan's songs, each once, with the plans that list them. Null when a song's past can't be read
 * in full, or when none was sung in the past year: then nobody has done any.
 */
export const songsSung = (
  items: readonly PlanItem[],
  histories: ReadonlyMap<string, SongPast>,
  /** Today in the congregation's calendar: plans still ahead prove nothing yet. */
  todayKey: string,
  orgTimeZone: string
): readonly SongsSung[] | null => {
  const songs = new Map<string, SongsSung>();
  for (const { item, songId } of songsToLead(items)) {
    const plans = plansBefore(histories.get(songId), todayKey, orgTimeZone);
    if (plans === null) {
      return null;
    }
    if (!songs.has(songId)) {
      songs.set(songId, { songId, title: item.title, plans });
    }
  }
  const sung = [...songs.values()];
  return sung.some(({ plans }) => plans.size > 0) ? sung : null;
};

/**
 * Each song with when they last did it, at their own service. Null until the past orders that
 * decide it are known. Being down for a plan is all Planning Center knows: it doesn't prove that
 * they know the song.
 */
export const songsDoneBy = (
  songs: readonly SongsSung[],
  seats: readonly PastSeat[],
  orderOf: PastOrderOf
): SongDone[] | null => {
  const learned = seats.filter(learnedSongs);
  // Every song is looked up before giving up, so all the orders to read are asked for at once.
  const done = songs.map(({ songId, title, plans }) => {
    const plays = [...plans].map(([planId, sortDate]) => ({
      planId,
      sortDate,
    }));
    const last = lastPlayedBy(songId, plays, learned, orderOf);
    return last === null
      ? null
      : { songId, title, last: last.play?.sortDate ?? null };
  });
  const known = done.filter((song) => song !== null);
  return known.length === done.length ? known : null;
};

/** "3 of 4 songs". */
export const songsDoneLabel = (songs: readonly SongDone[]): string => {
  const done = songs.filter(({ last }) => last !== null).length;
  return `${done} of ${songs.length} ${songs.length === 1 ? "song" : "songs"}`;
};
