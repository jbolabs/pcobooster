/** Which of a plan's songs to give rehearsal time first, and why. */
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  keyName,
  parseMusicalKey,
} from "@pcobooster/planning-center-models/key-theory";
import { keyLabelOf } from "@pcobooster/planning-center-models/plan-overview";
import {
  keyChangeNote,
  keyTransitions,
} from "@pcobooster/planning-center-models/plan-set-insights";
import { newToEverySongLabel } from "@pcobooster/planning-center-models/song-newcomers";
import type {
  Musician,
  PlanNewcomers,
  SongNewcomers,
} from "@pcobooster/planning-center-models/song-newcomers";
import { sparesOf } from "@pcobooster/planning-center-models/spare-items";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { warmUpIdOf } from "@pcobooster/planning-center-models/warm-up";

/** More than this and nothing would come first. */
const MOST_SONGS = 3;

export interface RehearseSong {
  /** The plan item. */
  readonly id: string;
  readonly title: string;
  readonly key: string | null;
  /** Who of its players is new to it. */
  readonly newcomers: SongNewcomers | null;
  /** The other reasons, such as "Last time in Bb". */
  readonly notes: readonly string[];
}

export interface Rehearsal {
  readonly songs: readonly RehearseSong[];
  /** Who needs the time for all of them. */
  readonly newToEverySong: readonly Musician[];
}

export interface SungBefore {
  readonly entries: readonly {
    readonly serviceTypeId: string | null;
    readonly sortDate: Date;
    readonly startingKey: string | null;
  }[];
  readonly truncated: boolean;
  readonly lastBefore: Date | null;
}

/** A key's name however it was typed, so A# and Bb are the same one. */
const nameOf = (key: string | null | undefined): string | null => {
  const parsed = parseMusicalKey(key);
  return parsed === null ? null : keyName(parsed);
};

/** The key it was last sung in, when that wasn't this one: this service's last time, or any's. */
const lastKeyNote = (
  item: PlanItem,
  held: SungBefore["entries"],
  serviceTypeId: string,
  dayOf: (date: Date) => string
): string | null => {
  const own = held.filter((entry) => entry.serviceTypeId === serviceTypeId);
  const [last, ...earlier] = (own.length > 0 ? own : held).toSorted(
    (a, b) => b.sortDate.getTime() - a.sortDate.getTime()
  );
  const key = nameOf(item.key?.startingKey);
  const lastKey = nameOf(last?.startingKey);
  if (last === undefined || key === null || lastKey === null) {
    return null;
  }
  const isSameKey = [last, ...earlier].some(
    ({ sortDate, startingKey }) =>
      dayOf(sortDate) === dayOf(last.sortDate) && nameOf(startingKey) === key
  );
  return isSameKey ? null : `Last time in ${lastKey}`;
};

const byRank = (a: readonly number[], b: readonly number[]): number =>
  a.map((rank, index) => (b[index] ?? 0) - rank).find((gap) => gap !== 0) ?? 0;

/**
 * At most three songs: the ones nobody has sung in a year, then those new to the most people,
 * then those in another key than last time, then those a hard key change leads into. Null until
 * every song's past is known, and when nothing stands out.
 */
export const rehearseFirst = (
  items: readonly PlanItem[],
  histories: ReadonlyMap<string, SungBefore>,
  { bySong, toEverySong }: PlanNewcomers,
  {
    serviceTypeId,
    todayKey,
    orgTimeZone,
  }: {
    readonly serviceTypeId: string;
    /** Today in the congregation's calendar: plans still ahead weren't sung yet. */
    readonly todayKey: string;
    readonly orgTimeZone: string;
  }
): Rehearsal | null => {
  const dayOf = (date: Date) => formatCalendarDayInTimeZone(date, orgTimeZone);
  const ordered = items.toSorted((a, b) => a.sequence - b.sequence);
  const spares = sparesOf(ordered);
  const warmUpId = warmUpIdOf(ordered);
  const jumps = new Map(
    keyTransitions(ordered).map((change) => [
      change.toItemId,
      keyChangeNote(change),
    ])
  );
  const ranked: {
    song: RehearseSong;
    songId: string;
    rank: readonly number[];
  }[] = [];
  for (const item of ordered) {
    const { id, itemType, song, title } = item;
    if (
      itemType !== "song" ||
      song === null ||
      spares.has(id) ||
      id === warmUpId
    ) {
      continue;
    }
    const history = histories.get(song.id);
    if (history === undefined) {
      return null;
    }
    const held = history.entries.filter(
      ({ sortDate }) => dayOf(sortDate) < todayKey
    );
    const isUnsung = held.length === 0 && !history.truncated;
    const unsungNote =
      history.lastBefore === null ? "Never sung here" : "Not sung in a year";
    const keyNote = lastKeyNote(item, held, serviceTypeId, dayOf);
    const jump = jumps.get(id) ?? null;
    const newTo = bySong.get(id) ?? null;
    const notes = [isUnsung ? unsungNote : null, keyNote, jump].filter(
      (note) => note !== null
    );
    if (newTo !== null || notes.length > 0) {
      ranked.push({
        song: {
          id,
          title,
          key: keyLabelOf(item.key),
          newcomers: newTo,
          notes,
        },
        songId: song.id,
        rank: [
          Number(isUnsung),
          newTo?.people.length ?? 0,
          Number(keyNote !== null),
          Number(jump !== null),
        ],
      });
    }
  }
  const first = ranked.toSorted((a, b) => byRank(a.rank, b.rank));
  const songs = first
    .filter(
      ({ songId }, index) =>
        first.findIndex((other) => other.songId === songId) === index
    )
    .slice(0, MOST_SONGS)
    .map(({ song }) => song);
  return songs.length === 0 && toEverySong.length === 0
    ? null
    : { songs, newToEverySong: toEverySong };
};

/** Why, without naming anyone: "New to 4 of 11 · Last time in Bb". */
export const rehearseReasons = ({ newcomers, notes }: RehearseSong): string =>
  [
    ...(newcomers === null
      ? []
      : [`New to ${newcomers.people.length} of ${newcomers.total}`]),
    ...notes,
  ].join(" · ");

/** "Way Maker (E): New to 4 of 11 · Last time in Bb". */
const rehearseLine = (song: RehearseSong): string =>
  `${song.key === null ? song.title : `${song.title} (${song.key})`}: ${rehearseReasons(song)}`;

/** The whole list for a message, without naming anyone. */
export const rehearsalLines = ({
  songs,
  newToEverySong,
}: Rehearsal): string[] => [
  ...songs.map(rehearseLine),
  ...(newToEverySong.length === 0
    ? []
    : [newToEverySongLabel(newToEverySong.length)]),
];
