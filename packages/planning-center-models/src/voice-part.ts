/**
 * Which voice a recording teaches, told from its name. Planning Center keeps no part on an
 * upload, so churches put it in the name: "Closer-alt.mp3", "Closer - TENOR.m4a".
 */

export type VoicePart = "soprano" | "alto" | "tenor" | "baritone" | "bass";

/** The words and short forms singers use, in the languages churches here name files in. */
const WORDS: Readonly<Record<VoicePart, string>> = {
  soprano: "sopranos?|soprani|sopran|sop",
  alto: "altos?|contraltos?|alt",
  tenor: "tenor(?:s|es|i)?|t[ée]nors?|ten",
  baritone: "baritones?|bar[ií]tono?|bari",
  bass: "bass(?:es)?|basso|bas|bajo|baixo",
};
const PARTS: readonly VoicePart[] = [
  "soprano",
  "alto",
  "tenor",
  "baritone",
  "bass",
];
const ANY_WORD = PARTS.map((part) => WORDS[part]).join("|");
const START = "(?<![\\p{L}\\p{N}])";
const END = "(?![\\p{L}\\p{N}])";
/** One part, or several sung from one file: "SOP/BASS", "Tenor 2". */
const NAMED = new RegExp(
  `${START}(?:${ANY_WORD})(?:\\s*[/&+,]\\s*(?:${ANY_WORD}))*(?:\\s*\\d)?${END}`,
  "giu"
);
const WORD_OF: readonly (readonly [VoicePart, RegExp])[] = PARTS.map((part) => [
  part,
  new RegExp(`${START}(?:${WORDS[part]})${END}`, "iu"),
]);

const EXTENSION = /\.[a-z0-9]{2,5}$/iu;
/** "04 Closer - Alto": an album's numbers differ between the parts of one song. */
const TRACK_NUMBER = /^\d+[\s._-]+/u;
/** A rehearsal mix says what its part is: "Vocals: Alto", never "Bass: Bass". */
const MIX_VOCAL = /^vocals?:/iu;
/** "Alto Sax" and "Bass Guitar" are played. */
const PLAYED =
  /(?<![\p{L}\p{N}])(?:sax\w*|guitars?|clef|flutes?|horns?|recorders?|trombones?|clarinets?)(?![\p{L}\p{N}])/iu;
/** What a band's own tracks are called; a "Bass" among them is the instrument. */
const BAND_TRACK =
  /(?<![\p{L}\p{N}])(?:drums?|perc\w*|piano|keys|pads?|synths?|organ|[ae]g\s*\d?|click|loops?)(?![\p{L}\p{N}])/iu;

/** "Closer - Tenor": spelled out, set apart and last, a part needs nothing beside it. */
const SPELLED_OUT = /[-_]\s*(?:sopranos?|altos?|tenors?)\s*$/iu;

interface NamedPart {
  readonly parts: readonly VoicePart[];
  /** The name around the part, the same for every part of one set of recordings. */
  readonly around: string;
}

const plainName = (fileName: string): string =>
  fileName.trim().replace(EXTENSION, "").replace(TRACK_NUMBER, "");

const around = (name: string, start: number, length: number): string =>
  `${name.slice(0, start)}*${name.slice(start + length)}`
    .toLowerCase()
    .replaceAll(/\s/gu, "");

const partNamedIn = (fileName: string): NamedPart | null => {
  const name = plainName(fileName);
  const match = [...name.matchAll(NAMED)].at(-1);
  if (match === undefined || PLAYED.test(name)) {
    return null;
  }
  const [words] = match;
  return {
    parts: WORD_OF.flatMap(([part, word]) => (word.test(words) ? [part] : [])),
    around: around(name, match.index, words.length),
  };
};

const bandTrackAround = (fileName: string): string | null => {
  const name = plainName(fileName);
  const match = BAND_TRACK.exec(name);
  return match === null ? null : around(name, match.index, match[0].length);
};

const sameParts = (left: NamedPart, right: NamedPart): boolean =>
  left.parts.join(",") === right.parts.join(",");

/**
 * The voice parts among some files, by file. A word alone proves little ("Ten Thousand", "alt"
 * for alternate, "Monte Alto"), so a part counts when it is spelled out at the end, or beside another
 * part of the same recording, as "Closer-alt" is beside "Closer-ten".
 */
export const voicePartsOf = (
  files: readonly { readonly id: string; readonly name: string }[]
): ReadonlyMap<string, readonly VoicePart[]> => {
  const named = files.flatMap(({ id, name }) => {
    const part = partNamedIn(name);
    return part === null ? [] : [{ id, name, part }];
  });
  const bandTracks = new Set(files.map(({ name }) => bandTrackAround(name)));
  return new Map(
    named.flatMap(({ id, name, part }): [string, readonly VoicePart[]][] => {
      if (MIX_VOCAL.test(name) || SPELLED_OUT.test(plainName(name))) {
        return [[id, part.parts]];
      }
      const besideAnother = named.some(
        ({ part: other }) =>
          other.around === part.around && !sameParts(other, part)
      );
      const instrument =
        part.parts.join(",") === "bass" && bandTracks.has(part.around);
      return besideAnother && !instrument ? [[id, part.parts]] : [];
    })
  );
};

const SINGERS =
  /(?<![\p{L}\p{N}])(?:vocals?|vocalists?|voices?|sing(?:ers?|ing)?|choirs?|chorus|bgvs?|coro|corul?|chor)(?![\p{L}\p{N}])/iu;

/**
 * The part someone sings, from their team and position together, such as "Vocals · Alto - AM".
 * "Bass" and "Baritone" are also instruments, so they count only on a team of singers.
 */
export const voicePartOfAssignment = (assignment: string): VoicePart | null => {
  if (PLAYED.test(assignment)) {
    return null;
  }
  const [part, ...others] = WORD_OF.flatMap(([name, word]) =>
    word.test(assignment) ? [name] : []
  );
  if (part === undefined || others.length > 0) {
    return null;
  }
  const mayPlay = part === "bass" || part === "baritone";
  return mayPlay && !SINGERS.test(assignment) ? null : part;
};
