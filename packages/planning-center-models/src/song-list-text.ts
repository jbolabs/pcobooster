/** A list of songs written by hand, such as one from a text message or an email. */
import { parseKey } from "@pcobooster/planning-center-models/chord-chart-chords";
import { keyInFileName } from "@pcobooster/planning-center-models/file-key";
import { normalizeSearchText } from "@pcobooster/planning-center-models/search-text";
import type {
  SongCatalogEntry,
  SongOptionSet,
} from "@pcobooster/planning-center-models/types";

/** One written line. */
export interface WrittenSong {
  /** The line without its number or bullet. */
  readonly text: string;
  /** What the title may be, likeliest first: "Way Maker (Leeland)", then "Way Maker". */
  readonly titles: readonly [string, ...string[]];
  /** The key it asks for, such as `Bb`. */
  readonly key: string | null;
}

/** Longer than any set; a paste with more lines than this is something else. */
const MOST_SONGS = 30;
const BULLET = /^\s*(?:[-*\u2022\u2013\u2014]+\s*|\d{1,2}\s*[.):-]\s+)+/u;
const LINK = /\bhttps?:\/\/\S+/giu;
const BRACKETS = /\s*[([][^)\]]*[)\]]/gu;
const KEY = "[A-G][#b\u266F\u266D]?m?";
const BRACKETED_KEY = new RegExp(
  `\\s*[([]\\s*(?:(?:[Kk]ey(?: of)?:?|[Ii]n)\\s+)?${KEY}\\s*[)\\]]`,
  "gu"
);
const KEY_AT_END = new RegExp(
  `(?:\\s*[-\\u2013\\u2014|,:]\\s*|\\s+)(?:(?:(?:[Ii]n (?:the )?)?[Kk]ey(?: of)?:?|[Ii]n)\\s+)?${KEY}$`,
  "u"
);
/** Who it is by or who leads it often follows one of these. */
const AFTER_TITLE = /\s+[-\u2013\u2014|]\s+|,\s+|\s+by\s+/u;
const HAS_LETTERS = /\p{L}/u;

const writtenSong = (line: string): WrittenSong | null => {
  const text = line.replace(LINK, "").replace(BULLET, "").trim();
  // "Sunday set:" heads the list.
  if (!HAS_LETTERS.test(text) || text.endsWith(":")) {
    return null;
  }
  const unbracketed = text.replace(BRACKETS, "").trim();
  const key = keyInFileName(text) ?? keyInFileName(unbracketed);
  const withoutKey = (title: string) =>
    key === null
      ? title
      : title.replace(BRACKETED_KEY, "").trim().replace(KEY_AT_END, "").trim();
  const title = withoutKey(text);
  const plain = withoutKey(unbracketed);
  const [first = ""] = plain.split(AFTER_TITLE);
  const others = [plain, first.trim()].filter(
    (other, index, all) =>
      other !== "" && other !== title && all.indexOf(other) === index
  );
  return { text, titles: [title, ...others], key: key?.name ?? null };
};

/** The songs in text someone pasted, or null when it isn't a list of them. */
export const parseSongList = (text: string): readonly WrittenSong[] | null => {
  const songs = text.split(/\r?\n/u).flatMap((line) => writtenSong(line) ?? []);
  return songs.length > 1 && songs.length <= MOST_SONGS ? songs : null;
};

/**
 * The song a written title means, from what a search for it found. Null when none has those words
 * together in its title: "Communion" is a theme of many songs and the title of none.
 */
export const songWritten = (
  title: string,
  found: readonly SongCatalogEntry[]
): SongCatalogEntry | null => {
  const written = ` ${normalizeSearchText(title)} `;
  return (
    found.find((song) =>
      ` ${normalizeSearchText(song.title)} `.includes(written)
    ) ?? null
  );
};

/** A song's options with the key asked for chosen, or null when no arrangement has it. */
export const optionsInKey = (
  options: SongOptionSet,
  key: string
): SongOptionSet | null => {
  const wanted = parseKey(key);
  const current = options.arrangements.filter(({ archived }) => !archived);
  // The arrangement it was last used with comes first.
  const arrangements = [
    ...current.filter(({ id }) => id === options.suggestedArrangementId),
    ...current.filter(({ id }) => id !== options.suggestedArrangementId),
  ];
  for (const { id, keys } of arrangements) {
    const match = keys.find(({ startingKey, name }) => {
      const has = parseKey(startingKey ?? name);
      return (
        has !== null &&
        has.pitch === wanted?.pitch &&
        has.minor === wanted.minor
      );
    });
    if (match !== undefined) {
      return {
        ...options,
        suggestedArrangementId: id,
        suggestedKeyId: match.id,
      };
    }
  }
  return null;
};
