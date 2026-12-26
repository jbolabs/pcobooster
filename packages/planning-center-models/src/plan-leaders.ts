/** Who could lead a plan's songs: what they led before, and the keys that would change for them. */
import {
  keyName,
  parseMusicalKey,
} from "@pcobooster/planning-center-models/key-theory";
import { lastPlayedBy } from "@pcobooster/planning-center-models/past-songs";
import type { PastOrderOf } from "@pcobooster/planning-center-models/past-songs";
import { matchesAssignmentPosition } from "@pcobooster/planning-center-models/plan-assignment-labels";
import { keyLabelOf } from "@pcobooster/planning-center-models/plan-overview";
import { resolvePositionIconId } from "@pcobooster/planning-center-models/position-icon";
import { sparesOf } from "@pcobooster/planning-center-models/spare-items";
import type {
  ArrangementOption,
  KeyOption,
  PlanItem,
  SongOptionSet,
} from "@pcobooster/planning-center-models/types";
import { warmUpIdOf } from "@pcobooster/planning-center-models/warm-up";

const LEADS_SONGS =
  /^(?:(?:worship|song|music|praise|service|band)\s+)?leaders?\b|^wl$/iu;

/** Whether the position is named for leading songs, such as "Worship Leader". */
export const isSongLeaderPosition = (positionName: string): boolean =>
  LEADS_SONGS.test(positionName.trim());

/** Whether someone in the position may lead songs: named for it, or a voice in churches that don't. */
export const mayLeadSongs = (positionName: string, teamName: string): boolean =>
  isSongLeaderPosition(positionName) ||
  resolvePositionIconId(positionName, teamName) === "mic-vocal";

const WHICH_SERVICE =
  /[\s\p{Pd}(,:/]+(?:am|a\.m\.|pm|p\.m\.|morning|evening)\)?$/iu;

/** "Leader-Am" and "Leader - PM" are both "Leader": one position, kept apart for each service. */
export const positionForAnyService = (name: string): string =>
  name.trim().replace(WHICH_SERVICE, "");

export interface SongToLead {
  readonly item: PlanItem;
  readonly songId: string;
}

/** The plan's songs in order, without the warm-up and the ones kept in reserve. */
export const songsToLead = (items: readonly PlanItem[]): SongToLead[] => {
  const warmUpId = warmUpIdOf(items);
  const spares = sparesOf(items);
  return items
    .toSorted((a, b) => a.sequence - b.sequence)
    .flatMap((item) =>
      item.song === null || item.id === warmUpId || spares.has(item.id)
        ? []
        : [{ item, songId: item.song.id }]
    );
};

interface Candidate {
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
}

interface PastPosition {
  readonly planId: string;
  readonly teamName: string;
  readonly positionName: string;
}

interface PastPlay {
  readonly planId: string | null;
  readonly sortDate: Date;
  readonly startingKey: string | null;
}

export interface KeyChange {
  readonly arrangement: ArrangementOption;
  readonly key: KeyOption;
  /** Null when the song has no key yet. */
  readonly from: string | null;
  readonly to: string;
}

export interface LedSong {
  readonly item: PlanItem;
  /** They were in the position when it was sung in the past year. */
  readonly led: boolean;
  readonly change: KeyChange | null;
  /** The key they last led it in, when the arrangement doesn't have that one. */
  readonly missingKey: string | null;
}

const WORDS = /[\p{L}\p{M}]+/gu;

const wordsOf = (text: string): string[] =>
  (text.toLowerCase().match(WORDS) ?? []).filter((word) => word !== "s");

/** Whether `words` holds the person's first name, and nothing that names someone else after it. */
const isNamedIn = (
  words: readonly string[],
  { firstName, lastName }: Candidate
): boolean => {
  const first = wordsOf(firstName);
  const [last = ""] = wordsOf(lastName);
  const at = words.findIndex((_word, index) =>
    first.every((part, offset) => words[index + offset] === part)
  );
  if (first.length === 0 || at === -1) {
    return false;
  }
  const next = words[at + first.length];
  return (
    next === undefined ||
    next === "key" ||
    next === last ||
    (next.length === 1 && last.startsWith(next))
  );
};

/** The key an arrangement keeps for one person, such as "Bb: Sam". */
const keyNamedFor = (
  keys: readonly KeyOption[],
  person: Candidate,
  candidates: readonly Candidate[]
): KeyOption | null =>
  keys.find((key) => {
    const words = wordsOf(key.name);
    const named = candidates.filter((candidate) => isNamedIn(words, candidate));
    return (
      keyLabelOf(key) !== null &&
      named.length === 1 &&
      named[0]?.id === person.id
    );
  }) ?? null;

/** One name for a key however it was typed, so A# and Bb are the same one. */
const pitchNameOf = (key: string | null | undefined): string | null => {
  if (key === null || key === undefined || key === "") {
    return null;
  }
  const parsed = parseMusicalKey(key);
  return parsed === null ? key : keyName(parsed);
};

/** The change from the item's key to `key`; null when it is the one it has. */
const changeTo = (
  item: PlanItem,
  arrangement: ArrangementOption,
  key: KeyOption
): KeyChange | null => {
  const to = keyLabelOf(key);
  return to === null ||
    pitchNameOf(key.startingKey) === pitchNameOf(item.key?.startingKey)
    ? null
    : { arrangement, key, from: keyLabelOf(item.key), to };
};

/**
 * "A to G": the keys a song starts in now and would start in. One that rises, "G to A", would read
 * as another change.
 */
export const keyChangeLabel = (
  item: PlanItem,
  { key, from, to }: KeyChange,
  write: (key: string) => string = String
): string => {
  const start = write(key.startingKey ?? to);
  return from === null
    ? start
    : `${write(item.key?.startingKey ?? from)} to ${start}`;
};

/**
 * Each song as this person would lead it. "Led" means they were in this position, for any service,
 * when a past plan sang it there: churches rarely say who led which one. Null until the past orders
 * that decide it are known.
 */
export const ledSongsOf = ({
  songs,
  person,
  candidates,
  position,
  pastPositions,
  plays,
  options,
  orderOf,
  now,
}: {
  songs: readonly SongToLead[];
  person: Candidate;
  /** Everyone who could take the position, to tell whose name a key carries. */
  candidates: readonly Candidate[];
  position: { readonly name: string; readonly teamName: string };
  pastPositions: readonly PastPosition[];
  /** Each song's plans in the past year and ahead. */
  plays: ReadonlyMap<string, readonly PastPlay[]>;
  /** Each song's arrangements and keys. */
  options: ReadonlyMap<string, SongOptionSet>;
  orderOf: PastOrderOf;
  now: Date;
}): LedSong[] | null => {
  const teamName = positionForAnyService(position.teamName);
  const positionName = positionForAnyService(position.name);
  const seats = pastPositions.filter(
    (past) =>
      positionForAnyService(past.teamName) === teamName &&
      matchesAssignmentPosition(
        positionForAnyService(past.positionName),
        positionName
      )
  );
  const led = songs.map(({ item, songId }): LedSong | null => {
    const past = (plays.get(songId) ?? []).filter(
      ({ sortDate }) => sortDate < now
    );
    const last = lastPlayedBy(songId, past, seats, orderOf);
    const lastInKey = lastPlayedBy(
      songId,
      past.filter(({ startingKey }) => pitchNameOf(startingKey) !== null),
      seats,
      orderOf
    );
    if (last === null || lastInKey === null) {
      return null;
    }
    const lastKey = pitchNameOf(lastInKey.play?.startingKey);
    const known = { item, led: last.play !== null };
    const arrangement = options
      .get(songId)
      ?.arrangements.find(({ id }) => id === item.arrangement?.id);
    if (arrangement === undefined) {
      return { ...known, change: null, missingKey: null };
    }
    const key =
      keyNamedFor(arrangement.keys, person, candidates) ??
      arrangement.keys.find(
        ({ startingKey }) =>
          lastKey !== null && pitchNameOf(startingKey) === lastKey
      );
    if (key !== undefined) {
      return {
        ...known,
        change: changeTo(item, arrangement, key),
        missingKey: null,
      };
    }
    return {
      ...known,
      change: null,
      missingKey:
        lastKey === pitchNameOf(item.key?.startingKey) ? null : lastKey,
    };
  });
  const known = led.filter((song) => song !== null);
  return known.length === led.length ? known : null;
};

/** Free people who led the most of the songs first; then the ones who are less tired. */
export const compareLeaders = (
  a: { readonly led: number; readonly tiredness: number | undefined },
  b: { readonly led: number; readonly tiredness: number | undefined }
): number => b.led - a.led || (a.tiredness ?? 0) - (b.tiredness ?? 0);

/** Whether keys should start ticked: not when charts may be printed, or half the songs are another service's. */
export const keysStartTicked = ({
  daysAhead,
  serviceCount,
}: {
  daysAhead: number;
  serviceCount: number;
}): boolean => daysAhead > 1 && serviceCount < 2;
