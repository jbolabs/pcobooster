import {
  NO_SONG_PRACTICE,
  songPracticesSchema,
  withSongPractice,
} from "@pcobooster/planning-center-models/practice";
import type { SongPractices } from "@pcobooster/planning-center-models/practice";
import { Option, Schema } from "effect";
import { flow } from "effect/Function";

/**
 * The capo each arrangement was last played with, kept on the device. A key chosen to try a song
 * in is not kept: next time, the chart must open in the plan's key.
 */
export const SONG_CAPOS_KEY = "practice-songs";

const none = (): SongPractices => ({});

export const decodeSongCapos = flow(
  Schema.decodeUnknownOption(songPracticesSchema),
  Option.getOrElse(none)
);

export const songCapo = (saved: SongPractices, arrangementId: string): number =>
  (saved[arrangementId] ?? NO_SONG_PRACTICE).capo;

export const withSongCapo = (
  saved: SongPractices,
  arrangementId: string,
  capo: number
): SongPractices => withSongPractice(saved, arrangementId, { capo });
