import type { PlanFile } from "@pcobooster/contracts/http/plan-files";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

import { fileBelongsToItem, planFileKind } from "../plan/files/model";

const isMix = (file: PlanFile): boolean =>
  file.providerType.startsWith("AttachmentRehearsalMix");

/** A mix's parts are named "Instrument: Part"; its full mix isn't. */
export const isMixPart = (file: PlanFile): boolean =>
  isMix(file) && file.name.includes(": ");

const rank = (file: PlanFile): number => {
  if (!isMix(file)) {
    return 0;
  }
  return isMixPart(file) ? 2 : 1;
};

/** The item's recordings, then its rehearsal mixes, the full mix before its parts. */
export const practiceTracks = (
  files: readonly PlanFile[],
  item: PlanItem
): PlanFile[] =>
  files
    .filter(
      (file) =>
        fileBelongsToItem(file, item) &&
        (file.streamable || file.downloadable) &&
        (isMix(file) || planFileKind(file) === "audio")
    )
    .toSorted(
      (left, right) =>
        rank(left) - rank(right) ||
        left.name.localeCompare(right.name, undefined, { numeric: true })
    );
