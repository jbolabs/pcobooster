import {
  byKey,
  byOwnPart,
  fileBelongsToItem,
  filesInOtherKeys,
  NO_OWN_PART,
} from "@pcobooster/client/song-files";
import type { OwnPart } from "@pcobooster/client/song-files";
import type { PlanFile } from "@pcobooster/contracts/http/plan-files";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

import { isMix, planFileKind } from "../plan/files/model";

/** A mix's parts are named "Instrument: Part"; its full mix isn't. */
export const isMixPart = (file: PlanFile): boolean =>
  isMix(file) && file.name.includes(": ");

const rank = (file: PlanFile): number => {
  if (!isMix(file)) {
    return 0;
  }
  return isMixPart(file) ? 2 : 1;
};

/**
 * The item's recordings, then its rehearsal mixes, the full mix before its parts. The part the
 * reader sings leads them all, and a recording in another key follows its kind.
 */
export const practiceTracks = (
  files: readonly PlanFile[],
  item: PlanItem,
  ownPart: OwnPart = NO_OWN_PART
): PlanFile[] => {
  const ownFirst = byOwnPart(ownPart);
  const inKeyFirst = byKey(filesInOtherKeys(files, [item]));
  return files
    .filter(
      (file) =>
        fileBelongsToItem(file, item) &&
        (file.streamable || file.downloadable) &&
        (isMix(file) || planFileKind(file) === "audio")
    )
    .toSorted(
      (left, right) =>
        ownFirst(left, right) ||
        rank(left) - rank(right) ||
        inKeyFirst(left, right) ||
        left.name.localeCompare(right.name, undefined, { numeric: true })
    );
};

/**
 * The recording the player shows. One in use stays when a late schedule brings another to the
 * front; before that it's the one carried on from an earlier song, else the first.
 */
export const shownTrack = (
  tracks: readonly PlanFile[],
  inUseId: string | null,
  startOn: PlanFile | null
): PlanFile | undefined =>
  tracks.find((file) => file.id === inUseId) ?? startOn ?? tracks[0];
