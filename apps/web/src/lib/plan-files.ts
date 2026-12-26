import {
  PLAN_FILE_LINK_TYPES,
  planFileDeclaresPdf,
  planFileIsUntyped,
} from "@pcobooster/contracts/http/plan-files";
import type { PlanFile } from "@pcobooster/contracts/http/plan-files";
import { otherKeyInFileName } from "@pcobooster/planning-center-models/file-key";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import type { VoicePart } from "@pcobooster/planning-center-models/voice-part";

/** `unknown`: Planning Center gives no type, so the viewer asks for a PDF and falls back to the link. */
export type FileKind =
  | "pdf"
  | "audio"
  | "video"
  | "image"
  | "document"
  | "link"
  | "unknown";
export const planFileKind = (file: PlanFile): FileKind => {
  const type = file.contentType.toLowerCase();
  const filename = file.filename.toLowerCase();
  const extension = file.fileType.toLowerCase();
  if (planFileDeclaresPdf(file)) {
    return "pdf";
  }
  if (PLAN_FILE_LINK_TYPES.has(file.providerType)) {
    return "link";
  }
  if (
    type.startsWith("audio/") ||
    /\.(?:mp3|m4a|wav|aac|ogg|flac)$/u.test(filename) ||
    extension === "audio"
  ) {
    return "audio";
  }
  if (type.startsWith("video/") || /\.(?:mp4|mov|webm)$/u.test(filename)) {
    return "video";
  }
  if (
    type.startsWith("image/") ||
    /\.(?:png|jpe?g|gif|webp)$/u.test(filename)
  ) {
    return "image";
  }
  if (/\.(?:docx?|pptx?|xlsx?|txt|rtf|pages)$/u.test(filename)) {
    return "document";
  }
  return planFileIsUntyped(file) ? "unknown" : "link";
};
/** The viewer asks the server for PDF bytes: declared PDFs, and files whose bytes may be one. */
export const opensAsPdf = (file: PlanFile): boolean =>
  ["pdf", "unknown"].includes(planFileKind(file));
export const fileBelongsToItem = (file: PlanFile, item: PlanItem): boolean =>
  (file.ownerType === "Item" && file.ownerId === item.id) ||
  (file.ownerType === "Song" && file.ownerId === item.song?.id) ||
  (file.ownerType === "Arrangement" && file.ownerId === item.arrangement?.id) ||
  (file.ownerType === "Key" && file.ownerId === item.key?.id);
/**
 * The song items with nothing to practice from: no chart, recording or other file. None when
 * no song has any, because that church keeps its files somewhere else.
 */
export const songsWithoutFiles = (
  items: readonly PlanItem[],
  files: readonly PlanFile[]
): ReadonlySet<string> => {
  const songs = items.filter((item) => item.itemType === "song");
  const without = songs.filter(
    (item) => !files.some((file) => fileBelongsToItem(file, item))
  );
  return new Set(
    without.length === songs.length ? [] : without.map(({ id }) => id)
  );
};
export const PLAN_LEVEL_GROUP = "Plan files";
export const fileGroupLabel = (file: PlanFile, items: PlanItem[]): string =>
  items.find((item) => fileBelongsToItem(file, item))?.title ??
  PLAN_LEVEL_GROUP;

export interface PlanFileGroup {
  label: string;
  files: PlanFile[];
}
/** Plan-wide files first, then each item's files in order-of-service order. */
export const groupPlanFiles = (
  files: readonly PlanFile[],
  items: PlanItem[]
): PlanFileGroup[] => {
  const groups = new Map<string, PlanFile[]>([[PLAN_LEVEL_GROUP, []]]);
  for (const item of items) {
    groups.set(item.title, groups.get(item.title) ?? []);
  }
  for (const file of files) {
    const label = fileGroupLabel(file, items);
    groups.set(label, [...(groups.get(label) ?? []), file]);
  }
  const nonEmpty: PlanFileGroup[] = [];
  for (const [label, grouped] of groups) {
    if (grouped.length > 0) {
      nonEmpty.push({ label, files: grouped });
    }
  }
  return nonEmpty;
};

export type FileSection = "charts" | "audio" | "mix" | "video" | "other";
/** Section headings, in the order sections appear. */
export const fileSectionLabel: Record<FileSection, string> = {
  charts: "Charts",
  audio: "Audio",
  mix: "Rehearsal mix",
  video: "Video",
  other: "Other",
};
const sectionOrder = Object.keys(fileSectionLabel).filter(
  (section): section is FileSection => section in fileSectionLabel
);

/**
 * What a file is for, from Planning Center's attachment type. Organizations' own labels
 * cover only some rehearsal-mix parts, so they can't group every file.
 */
export const planFileSection = (file: PlanFile): FileSection => {
  if (file.providerType.startsWith("AttachmentRehearsalMix")) {
    return "mix";
  }
  const kind = planFileKind(file);
  if (file.providerType.startsWith("AttachmentChart") || kind === "pdf") {
    return "charts";
  }
  if (kind === "audio" || file.providerType === "AttachmentSpotify") {
    return "audio";
  }
  if (
    kind === "video" ||
    ["AttachmentYoutube", "AttachmentVimeo"].includes(file.providerType)
  ) {
    return "video";
  }
  return "other";
};

/** The voices each recording teaches, by file. */
export type VoiceParts = ReadonlyMap<string, readonly VoicePart[]>;
const NO_VOICE_PARTS: VoiceParts = new Map();

/**
 * The file to open among `files`, given the one open before: the file itself, else (on
 * another song) the same part or chart by name ("Bass: Bass", "Lyrics"), else the same voice
 * ("Closer-alt" after "Opener-alt"), else the same generated chart in another key. Stepping through a set so keeps your place. Null when
 * nothing corresponds, and the first file opens instead.
 */
export const continuingFile = (
  files: readonly PlanFile[],
  previous: PlanFile | undefined,
  voiceParts: VoiceParts = NO_VOICE_PARTS
): PlanFile | null => {
  if (previous === undefined) {
    return null;
  }
  const same = files.find((file) => file.id === previous.id);
  if (same !== undefined) {
    return same;
  }
  const byName = files.find((file) => file.name === previous.name);
  if (byName !== undefined) {
    return byName;
  }
  const voices = new Set(voiceParts.get(previous.id));
  const sameVoice = files.find(
    (file) =>
      planFileSection(file) === planFileSection(previous) &&
      voiceParts.get(file.id)?.some((voice) => voices.has(voice)) === true
  );
  if (sameVoice !== undefined) {
    return sameVoice;
  }
  if (!previous.providerType.startsWith("AttachmentChart")) {
    return null;
  }
  return (
    files.find((file) => file.providerType === previous.providerType) ?? null
  );
};

/** Files whose name states another key than the one planned, with that key. */
export type OtherKeys = ReadonlyMap<string, string>;
const NO_OTHER_KEYS: OtherKeys = new Map();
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

/** Generated charts lead, chord before lyric; then other charts and uploads. */
const chartRank = (file: PlanFile): number => {
  const ranks = [
    "AttachmentChart::Chord",
    "AttachmentChart::Lyric",
    "AttachmentChartPro",
  ];
  const rank = ranks.indexOf(file.providerType);
  return rank === -1 ? ranks.length : rank;
};
const byName = (left: PlanFile, right: PlanFile): number =>
  left.name.localeCompare(right.name, undefined, { numeric: true });
type FileOrder = (left: PlanFile, right: PlanFile) => number;
/** Files in the planned key, or naming none, before those in another. */
const byKey =
  (otherKeys: OtherKeys): FileOrder =>
  (left, right) =>
    Number(otherKeys.has(left.id)) - Number(otherKeys.has(right.id));
export const byOwnPart =
  (ownPart: OwnPart): FileOrder =>
  (left, right) =>
    Number(ownPart.has(right.id)) - Number(ownPart.has(left.id));
const sectionOrderOf = (
  section: FileSection,
  otherKeys: OtherKeys,
  ownPart: OwnPart
): FileOrder => {
  const inKey = byKey(otherKeys);
  const ownFirst = byOwnPart(ownPart);
  if (section === "charts") {
    return (left, right) =>
      inKey(left, right) ||
      chartRank(left) - chartRank(right) ||
      byName(left, right);
  }
  if (section === "mix") {
    // Full mixes first; parts are named "Instrument: Part", so name order groups them.
    return (left, right) =>
      ownFirst(left, right) ||
      Number(left.name.includes(": ")) - Number(right.name.includes(": ")) ||
      inKey(left, right) ||
      byName(left, right);
  }
  return (left, right) => ownFirst(left, right) || inKey(left, right);
};

export interface PlanFileSection {
  section: FileSection;
  files: PlanFile[];
}
/** A song's files by section, in reading order, leaving out empty sections. */
export const sectionPlanFiles = (
  files: readonly PlanFile[],
  otherKeys: OtherKeys = NO_OTHER_KEYS,
  ownPart: OwnPart = NO_OWN_PART
): PlanFileSection[] =>
  sectionOrder.flatMap((section) => {
    const matching = files.filter((file) => planFileSection(file) === section);
    return matching.length === 0
      ? []
      : [
          {
            section,
            files: matching.toSorted(
              sectionOrderOf(section, otherKeys, ownPart)
            ),
          },
        ];
  });

/** Files in the order the browser lists them: by song, then by section. */
export const orderedPlanFiles = (
  files: readonly PlanFile[],
  items: PlanItem[],
  otherKeys: OtherKeys,
  ownPart: OwnPart
): PlanFile[] =>
  groupPlanFiles(files, items).flatMap((group) =>
    sectionPlanFiles(group.files, otherKeys, ownPart).flatMap(
      (section) => section.files
    )
  );

/** Embed only recognized YouTube video IDs, never an arbitrary attachment URL. */
export const youtubeEmbedUrl = (url: string): string | null => {
  if (!URL.canParse(url)) {
    return null;
  }
  const parsed = new URL(url);
  const hosts = [
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "youtu.be",
    "www.youtu.be",
  ];
  if (parsed.protocol !== "https:" || !hosts.includes(parsed.hostname)) {
    return null;
  }
  const videoId = parsed.hostname.endsWith("youtu.be")
    ? parsed.pathname.slice(1)
    : (parsed.searchParams.get("v") ??
      /^\/(?:embed|shorts)\/(?<id>[\w-]+)$/u.exec(parsed.pathname)?.groups?.id);
  return videoId !== undefined &&
    videoId !== null &&
    /^[\w-]{11}$/u.test(videoId)
    ? `https://www.youtube-nocookie.com/embed/${videoId}`
    : null;
};
