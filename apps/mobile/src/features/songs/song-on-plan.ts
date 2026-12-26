import { clampPlanItemLength } from "@pcobooster/planning-center-models/plan-item-draft";
import { createOptimisticSongPlanItem } from "@pcobooster/planning-center-models/plan-item-order";
import type {
  PlanItem,
  SongOptionSet,
} from "@pcobooster/planning-center-models/types";

import type { ItemCreate } from "../plan/content-writes";
import type { SongOpenedIn } from "./detail";

/** The arrangement and key a song goes on a plan in; empty for none. */
export interface SongPick {
  readonly arrangementId: string;
  readonly keyId: string;
}

/** What a song goes on a plan in until someone picks: what its page was opened in, if it has it. */
export const firstPick = (
  { arrangements, suggestedArrangementId, suggestedKeyId }: SongOptionSet,
  openedIn: SongOpenedIn
): SongPick => {
  const arrangement = arrangements.find(
    ({ id }) => id === openedIn.arrangementId
  );
  if (arrangement === undefined) {
    return {
      arrangementId: suggestedArrangementId ?? "",
      keyId: suggestedKeyId ?? "",
    };
  }
  const key =
    arrangement.keys.find(({ id }) => id === openedIn.keyId) ??
    arrangement.keys[0];
  return { arrangementId: arrangement.id, keyId: key?.id ?? "" };
};

/** A plan's new item: what Planning Center is sent, and the row shown meanwhile. */
interface NewPlanSong {
  readonly input: ItemCreate;
  readonly item: PlanItem;
}

/** A song as a plan's new item. */
export const songOnPlan = (
  { song, arrangements }: SongOptionSet,
  { arrangementId, keyId }: SongPick
): NewPlanSong => {
  const arrangement = arrangements.find(({ id }) => id === arrangementId);
  const key = arrangement?.keys.find(({ id }) => id === keyId);
  const length =
    arrangement === undefined || arrangement.length === null
      ? null
      : clampPlanItemLength(arrangement.length);
  return {
    input: {
      songId: song.id,
      title: song.title,
      arrangementId: arrangement?.id,
      keyId: key?.id,
      length: length ?? undefined,
    },
    item: {
      ...createOptimisticSongPlanItem(`optimistic-song-${song.id}`, song, 0),
      arrangement:
        arrangement === undefined ? null : { ...arrangement, archivedAt: null },
      key: key ?? null,
      length,
    },
  };
};
