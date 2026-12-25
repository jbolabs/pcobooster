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

/** Whether the file is attached to the item, or to its song, arrangement, or key. */
export const fileBelongsToItem = (file: PlanFile, item: PlanItem): boolean =>
  (file.ownerType === "Item" && file.ownerId === item.id) ||
  (file.ownerType === "Song" && file.ownerId === item.song?.id) ||
  (file.ownerType === "Arrangement" && file.ownerId === item.arrangement?.id) ||
  (file.ownerType === "Key" && file.ownerId === item.key?.id);

export interface PlanFileGroup {
  readonly id: string;
  readonly title: string;
  readonly files: PlanFile[];
}

/** Keep identical song titles distinct, and put shared files beside their first use. */
export const groupPlanFiles = (
  files: readonly PlanFile[],
  items: readonly PlanItem[]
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
  return [plan, ...groups.values()].filter((group) => group.files.length > 0);
};
