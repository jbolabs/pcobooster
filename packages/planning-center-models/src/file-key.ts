/**
 * The key a file is written or recorded in, told from its name. Planning Center keeps no key
 * on an upload, so churches put it in the name: "Lead Sheet C", "Closer - Bb.pdf", "Mix (D)".
 */
import { parseKey } from "@pcobooster/planning-center-models/chord-chart-chords";
import type { MusicalKey } from "@pcobooster/planning-center-models/chord-chart-chords";

const KEY = "[A-G][#b♯♭]?m?";
const EXTENSION = /\.[a-z0-9]{2,5}$/iu;
/** "(D)", "[Key of D]". */
const BRACKETED = new RegExp(
  `[([]\\s*(?:(?:[Kk]ey(?: of)?:?|[Ii]n)\\s+)?(?<key>${KEY})\\s*[)\\]]`,
  "gu"
);
/** "Closer - D - Rhythm" reads as three parts. */
const PARTS = /\s+[-\u2013|]\s+/u;
const WHOLE = new RegExp(`^(?<key>${KEY})$`, "u");
/** "Chord Chart in D", "Key: D". */
const SAID = new RegExp(
  `(?:^|[\\s_-])(?:[Kk]ey(?: of)?:?|[Ii]n)\\s+(?<key>${KEY})$`,
  "u"
);
/** "Closer-D", "Closer_D". */
const DASHED = new RegExp(
  `(?<before>\\S+?)\\s*[-\\u2013_]\\s*(?<key>${KEY})$`,
  "u"
);
/** "Lead Sheet D". */
const LAST_WORD = new RegExp(`(?<before>\\S+)\\s+(?<key>${KEY})$`, "u");
/** "D-E", "Bb/C": more than one key, so neither is the file's. */
const TWO_KEYS = new RegExp(
  `(?:^|[\\s([_])${KEY}\\s*[-\\u2013/>]+\\s*${KEY}\\b`,
  "u"
);

/** "Part B", "Plan B": a letter, not a key. */
const LETTERED =
  /^(?:part|side|version|verse|chorus|section|option|take|group|choir|plan|service|page|exhibit|vitamin)$/iu;
/** Endings that are also words ("Who I Am", "Part A", "e" in Romanian), kept only after these. */
const ALSO_WORDS: ReadonlySet<string> = new Set(["A", "Am", "E"]);
const CHART_WORD =
  /^(?:sheet|chart|charts|chords?|rhythm|score|vocals?|lyrics|music|piano|guitar|satb?|key)$/iu;

/** A capo names two keys, and a horn's part is written in a key the song isn't heard in. */
const WRITTEN_ELSEWHERE =
  /\b(?:capo|trumpets?|cornets?|clarinets?|sax(?:es|ophones?)?|horns?|flugelhorns?|trombones?|euphoniums?|tubas?|brass|woodwinds?|winds|instruments?)\b/iu;

const keyInPart = (part: string): string | undefined => {
  const plain = WHOLE.exec(part) ?? SAID.exec(part);
  if (plain !== null) {
    return plain.groups?.key;
  }
  const dashed = DASHED.exec(part)?.groups;
  if (dashed !== undefined) {
    return LETTERED.test(dashed.before) ? undefined : dashed.key;
  }
  const last = LAST_WORD.exec(part)?.groups;
  if (last === undefined || LETTERED.test(last.before)) {
    return undefined;
  }
  return ALSO_WORDS.has(last.key) && !CHART_WORD.test(last.before)
    ? undefined
    : last.key;
};

/** The one key a file's name states, or null when it states none, several, or may not mean one. */
export const keyInFileName = (fileName: string): MusicalKey | null => {
  const name = fileName.trim().replace(EXTENSION, "").trim();
  if (WRITTEN_ELSEWHERE.test(name) || TWO_KEYS.test(name)) {
    return null;
  }
  // A key is never the first part: "A - Closer" may be a list's letter.
  const [first = "", ...rest] = name.split(PARTS);
  const found = [
    ...[...name.matchAll(BRACKETED)].map((match) => match.groups?.key),
    ...(WHOLE.test(first) ? [] : [keyInPart(first)]),
    ...rest.map(keyInPart),
  ].flatMap((key) => parseKey(key) ?? []);
  const [key] = found;
  return key !== undefined &&
    found.every(({ name: other }) => other === key.name)
    ? key
    : null;
};

const SEMITONES = 12;
/** From a minor key up to the major key with the same notes. */
const TO_RELATIVE_MAJOR = 3;
/** The major key with the same notes, so A minor and C count as one. */
const signature = ({ pitch, minor }: MusicalKey): number =>
  (pitch + (minor ? TO_RELATIVE_MAJOR : 0)) % SEMITONES;

/**
 * The key a file's name states when the song is planned in another, such as `Bb`. Null when they
 * agree or either is unknown. A song that changes key is in both; "D" may be loose for D minor.
 */
export const otherKeyInFileName = (
  fileName: string,
  planned: {
    readonly startingKey: string | null;
    readonly endingKey: string | null;
  } | null
): string | null => {
  const key = keyInFileName(fileName);
  const plannedKeys = [planned?.startingKey, planned?.endingKey].flatMap(
    (name) => parseKey(name) ?? []
  );
  if (key === null || plannedKeys.length === 0) {
    return null;
  }
  return plannedKeys.some(
    (other) => other.pitch === key.pitch || signature(other) === signature(key)
  )
    ? null
    : key.name;
};
