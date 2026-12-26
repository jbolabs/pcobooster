/**
 * What the names of a plan's files say: which are in another key than planned, which teach a voice,
 * and which of those is the reader's own. Used only to order and label; no file is ever left out.
 */
import type { PlanFile } from "@pcobooster/contracts/http/plan-files";
import { otherKeyInFileName } from "@pcobooster/planning-center-models/file-key";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { voicePartOfAssignment } from "@pcobooster/planning-center-models/voice-part";
import type { VoicePart } from "@pcobooster/planning-center-models/voice-part";

/** Whether the file is attached to the item, or to its song, arrangement, or key. */
export const fileBelongsToItem = (file: PlanFile, item: PlanItem): boolean =>
  (file.ownerType === "Item" && file.ownerId === item.id) ||
  (file.ownerType === "Song" && file.ownerId === item.song?.id) ||
  (file.ownerType === "Arrangement" && file.ownerId === item.arrangement?.id) ||
  (file.ownerType === "Key" && file.ownerId === item.key?.id);

/** The voices each recording teaches, by file. */
export type VoiceParts = ReadonlyMap<string, readonly VoicePart[]>;
export const NO_VOICE_PARTS: VoiceParts = new Map();
/** Files whose name states another key than the one planned, with that key. */
export type OtherKeys = ReadonlyMap<string, string>;
export const NO_OTHER_KEYS: OtherKeys = new Map();
/** The recordings of the part the reader sings, by file. */
export type OwnPart = ReadonlySet<string>;
export const NO_OWN_PART: OwnPart = new Set();

/**
 * The files named for a key none of their songs is planned in. Planning Center draws its own
 * charts, and a file attached to a key is that key's, so neither is judged by its name.
 */
export const filesInOtherKeys = (
  files: readonly PlanFile[],
  items: readonly PlanItem[]
): OtherKeys =>
  new Map(
    files.flatMap((file): [string, string][] => {
      if (
        file.ownerType === "Key" ||
        file.providerType.startsWith("AttachmentChart")
      ) {
        return [];
      }
      const others = items.flatMap((item) =>
        fileBelongsToItem(file, item)
          ? [otherKeyInFileName(file.name, item.key)]
          : []
      );
      const [other = null] = others;
      return other === null || others.includes(null) ? [] : [[file.id, other]];
    })
  );

/** The recordings of the part the reader is scheduled to sing on the plan. */
export const ownPartOn = (
  planId: string,
  voiceParts: VoiceParts,
  schedule: readonly {
    readonly planId: string;
    readonly assignment: string;
  }[]
): OwnPart => {
  const sung = new Set(
    schedule.flatMap((entry) =>
      entry.planId === planId
        ? (voicePartOfAssignment(entry.assignment) ?? [])
        : []
    )
  );
  return new Set(
    [...voiceParts].flatMap(([fileId, parts]) =>
      parts.some((part) => sung.has(part)) ? [fileId] : []
    )
  );
};

export type FileOrder = (left: PlanFile, right: PlanFile) => number;
/** Files in the planned key, or naming none, before those in another. */
export const byKey =
  (otherKeys: OtherKeys): FileOrder =>
  (left, right) =>
    Number(otherKeys.has(left.id)) - Number(otherKeys.has(right.id));
export const byOwnPart =
  (ownPart: OwnPart): FileOrder =>
  (left, right) =>
    Number(ownPart.has(right.id)) - Number(ownPart.has(left.id));

/**
 * The file among `files` that matches one from another song: the file itself, else the same part
 * or chart by name ("Bass: Bass", "Lyrics"), else the same voice ("Closer-alt" after "Opener-alt").
 */
export const counterpartOf = (
  files: readonly PlanFile[],
  previous: PlanFile,
  voiceParts: VoiceParts,
  sameKind: (file: PlanFile) => boolean = () => true
): PlanFile | null => {
  const voices = new Set(voiceParts.get(previous.id));
  return (
    files.find((file) => file.id === previous.id) ??
    files.find((file) => file.name === previous.name) ??
    files.find(
      (file) =>
        sameKind(file) &&
        voiceParts.get(file.id)?.some((voice) => voices.has(voice)) === true
    ) ??
    null
  );
};
