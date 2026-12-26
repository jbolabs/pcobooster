import {
  byKey,
  byOwnPart,
  fileBelongsToItem,
  filesInOtherKeys,
  NO_OWN_PART,
} from "@pcobooster/client/song-files";
import type { OtherKeys, OwnPart } from "@pcobooster/client/song-files";
import {
  PLAN_FILE_LINK_TYPES,
  planFileDeclaresPdf,
  planFileIsUntyped,
} from "@pcobooster/contracts/http/plan-files";
import type { PlanFile } from "@pcobooster/contracts/http/plan-files";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

import type { AppSymbolName } from "../../../design/symbols";

/** `unknown`: Planning Center gives no type, so the preview asks for a PDF and falls back to the link. */
export type PlanFileKind =
  | "pdf"
  | "audio"
  | "video"
  | "document"
  | "link"
  | "unknown";
const AUDIO_FILE = /\.(?:mp3|m4a|wav|aac|ogg|flac)$/u;
const VIDEO_FILE = /\.(?:mp4|mov|webm)$/u;
const DOCUMENT_FILE =
  /\.(?:png|jpe?g|gif|webp|docx?|pptx?|xlsx?|txt|rtf|pages)$/u;

export const planFileKind = (file: PlanFile): PlanFileKind => {
  const type = file.contentType.toLowerCase();
  const filename = file.filename.toLowerCase();
  if (planFileDeclaresPdf(file)) {
    return "pdf";
  }
  if (PLAN_FILE_LINK_TYPES.has(file.providerType)) {
    return "link";
  }
  if (type.startsWith("audio/") || AUDIO_FILE.test(filename)) {
    return "audio";
  }
  if (type.startsWith("video/") || VIDEO_FILE.test(filename)) {
    return "video";
  }
  if (type.startsWith("image/") || DOCUMENT_FILE.test(filename)) {
    return "document";
  }
  return planFileIsUntyped(file) ? "unknown" : "link";
};

interface PlanFileLook {
  readonly symbol: AppSymbolName;
  readonly label: string;
}

const IMAGE_FILE = /\.(?:png|jpe?g|gif|webp)$/u;
const KIND_LOOKS: Record<PlanFileKind, PlanFileLook> = {
  audio: { symbol: "audio", label: "Audio" },
  document: { symbol: "document", label: "Document" },
  link: { symbol: "link", label: "Link" },
  pdf: { symbol: "document", label: "PDF" },
  unknown: { symbol: "attachment", label: "File" },
  video: { symbol: "video", label: "Video" },
};

/** The icon and type name a file's row shows, as a song's files do. */
export const planFileLook = (file: PlanFile): PlanFileLook => {
  const kind = planFileKind(file);
  const isImage =
    file.contentType.toLowerCase().startsWith("image/") ||
    IMAGE_FILE.test(file.filename.toLowerCase());
  return kind === "document" && isImage
    ? { symbol: "image", label: "Image" }
    : KIND_LOOKS[kind];
};

export interface PlanFileGroup {
  readonly id: string;
  readonly title: string;
  readonly files: PlanFile[];
}

/** A rehearsal mix's recordings, whatever type Planning Center gives them. */
export const isMix = (file: PlanFile): boolean =>
  file.providerType.startsWith("AttachmentRehearsalMix");

/** The icon and type beside a file's name, and the key it is in when that isn't the planned one. */
export const planFileDetail = (
  file: PlanFile,
  otherKeys: OtherKeys
): string => {
  const { label } = planFileLook(file);
  const otherKey = otherKeys.get(file.id);
  return otherKey === undefined ? label : `${label} · In ${otherKey}`;
};

const rowKind = (file: PlanFile): PlanFileKind =>
  isMix(file) ? "audio" : planFileKind(file);

/**
 * The reader's own part before the other recordings, and a file in another key after its kind.
 * Files change places only with their own kind, so the rest of the list stays as it was.
 */
const orderFiles = (
  files: readonly PlanFile[],
  otherKeys: OtherKeys,
  ownPart: OwnPart
): PlanFile[] => {
  const ownFirst = byOwnPart(ownPart);
  const inKeyFirst = byKey(otherKeys);
  const waiting = files.toSorted(
    (left, right) => ownFirst(left, right) || inKeyFirst(left, right)
  );
  return files.flatMap((file) =>
    waiting.splice(
      waiting.findIndex((next) => rowKind(next) === rowKind(file)),
      1
    )
  );
};

/** Keep identical song titles distinct, and put shared files beside their first use. */
export const groupPlanFiles = (
  files: readonly PlanFile[],
  items: readonly PlanItem[],
  ownPart: OwnPart = NO_OWN_PART
): PlanFileGroup[] => {
  const plan: PlanFileGroup = { id: "plan", title: "Plan files", files: [] };
  const groups = new Map<string, PlanFileGroup>(
    items.map((item) => [
      item.id,
      {
        id: item.id,
        title: item.title || "Untitled item",
        files: [],
      },
    ])
  );
  for (const file of files) {
    const item = items.find((candidate) => fileBelongsToItem(file, candidate));
    const group = item === undefined ? plan : (groups.get(item.id) ?? plan);
    group.files.push(file);
  }
  const otherKeys = filesInOtherKeys(files, items);
  return [plan, ...groups.values()].flatMap((group) =>
    group.files.length === 0
      ? []
      : [{ ...group, files: orderFiles(group.files, otherKeys, ownPart) }]
  );
};
