import { fileBelongsToItem } from "@pcobooster/client/song-files";
import type { PlanFile } from "@pcobooster/contracts/http/plan-files";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

import { planFileKind } from "../plan/files/model";
import type { PlanIds } from "../plan/reads";
import { MAX_PREVIEW_BYTES } from "../songs/attachments";
import type { ChordChartArrangement } from "../songs/detail";
import {
  previewFolderSegment,
  safeFileName,
  SAVED_FOLDER_PREFIX,
} from "../songs/previews";
import type { PreviewFiles } from "../songs/previews";
import { isMixPart, practiceTracks } from "./tracks";

/** The system player reads a saved recording's format from its extension. */
const AUDIO_EXTENSIONS = new Map(
  Object.entries({
    "audio/aac": ".aac",
    "audio/m4a": ".m4a",
    "audio/mp4": ".m4a",
    "audio/mpeg": ".mp3",
    "audio/wav": ".wav",
    "audio/x-m4a": ".m4a",
    "audio/x-wav": ".wav",
  })
);
const HAS_EXTENSION = /\.[a-z0-9]{2,4}$/iu;

/** Where a plan file is saved on the device; the same file always has the same place. */
export const savedFilePlace = (ids: PlanIds, file: PlanFile) => {
  const name = safeFileName(file.filename || file.name, "Attachment");
  const extension =
    planFileKind(file) === "pdf"
      ? ".pdf"
      : (AUDIO_EXTENSIONS.get(file.contentType.toLowerCase()) ?? "");
  return {
    folder: `${SAVED_FOLDER_PREFIX}${previewFolderSegment(ids.serviceTypeId, ids.planId, file.id)}`,
    name: HAS_EXTENSION.test(name) ? name : `${name}${extension}`,
  };
};

/** The saved copy of a plan file, or null when it isn't on the device. */
export const savedFileUri = (
  files: PreviewFiles,
  scope: string,
  ids: PlanIds,
  file: PlanFile
): string | null => {
  const { folder, name } = savedFilePlace(ids, file);
  return files.saved(scope, folder, name);
};

/**
 * The files a saved set keeps: each song's recordings and full mixes, and its PDF charts when it
 * has no chart text. A mix's separate parts stay online, since a set of them can fill a phone, and
 * so does anything Planning Center doesn't let people download.
 */
export const filesToSave = (
  files: readonly PlanFile[],
  items: readonly PlanItem[],
  hasChartText: (item: PlanItem) => boolean
): PlanFile[] => {
  const chosen = new Map<string, PlanFile>();
  for (const item of items) {
    if (item.song === null) {
      continue;
    }
    const recordings = practiceTracks(files, item).filter(
      (file) => !isMixPart(file)
    );
    const charts = hasChartText(item)
      ? []
      : files.filter(
          (file) =>
            planFileKind(file) === "pdf" && fileBelongsToItem(file, item)
        );
    for (const file of [...recordings, ...charts]) {
      if (file.downloadable && file.size <= MAX_PREVIEW_BYTES) {
        chosen.set(file.id, file);
      }
    }
  }
  return [...chosen.values()];
};

/** Whether the item's own arrangement has a chart to read as text. */
export const itemHasChartText = (
  item: PlanItem,
  arrangements: readonly Pick<ChordChartArrangement, "id" | "chordChart">[]
): boolean =>
  arrangements.some(
    (arrangement) =>
      arrangement.id === item.arrangement?.id &&
      arrangement.chordChart.trim() !== ""
  );
