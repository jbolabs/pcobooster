import { ranLength } from "@pcobooster/planning-center-models/plan-item-cues";
import { planItemArrangementOf } from "@pcobooster/planning-center-models/plan-item-order";
import { formatDuration } from "@pcobooster/planning-center-models/plan-overview";
import { tempoLabel } from "@pcobooster/planning-center-models/song-library";
import type {
  ArrangementOption,
  KeyOption,
  PlanItem,
  SongOptionSet,
} from "@pcobooster/planning-center-models/types";

import { isPlaceholderId } from "../placeholder-ids";

export const itemTitle = (item: PlanItem): string =>
  item.title === "" ? "Untitled item" : item.title;
export const lengthLabel = (seconds: number | null): string =>
  seconds === null ? "-:--" : (formatDuration(seconds) ?? "-:--");
/** An item's length, then whether it is outside the service and how long it really ran. */
export const timeFacts = (item: PlanItem): [string, ...string[]] => {
  const ran = ranLength(item);
  return [
    lengthLabel(item.length),
    ...(item.servicePosition === "during"
      ? []
      : [item.servicePosition === "pre" ? "before" : "after"]),
    ...(ran === null ? [] : [`ran ${lengthLabel(ran)}`]),
  ];
};
export const songUrl = (songId: string): string =>
  `https://services.planningcenteronline.com/songs/${songId}`;
/** A song's arrangement and key after a pick: undefined keeps the current one, null clears it. */
export const pickedSong = (
  item: PlanItem,
  arrangement: ArrangementOption | null | undefined,
  key: KeyOption | null | undefined
): Pick<PlanItem, "arrangement" | "key"> => {
  let chosen = item.arrangement;
  if (arrangement === null) {
    chosen = null;
  } else if (arrangement !== undefined) {
    chosen = planItemArrangementOf(arrangement);
  }
  return { arrangement: chosen, key: key === undefined ? item.key : key };
};
/** The arrangements a key can be picked from: live ones that have keys. */
export const keyedArrangements = (
  options?: SongOptionSet
): ArrangementOption[] =>
  (options?.arrangements ?? []).filter(
    (arrangement) => !arrangement.archived && arrangement.keys.length > 0
  );
/** Picking the item's own arrangement and key changes nothing. */
export const isCurrentKey = (
  item: PlanItem,
  arrangement: ArrangementOption,
  key: KeyOption
): boolean =>
  item.arrangement?.id === arrangement.id && item.key?.id === key.id;
/** "4 songs, 10 items" (Swift's run sheet summary). */
export const summaryCounts = (songs: number, items: number): string =>
  `${songs === 1 ? "1 song" : `${songs} songs`}, ${items} items`;
/** What a length leaves of the time the service has. Null when it fills it or no end is set. */
export const fitLabel = (
  length: number,
  slot: number | null
): { text: string; isOver: boolean } | null => {
  if (slot === null || length === slot) {
    return null;
  }
  return length > slot
    ? { text: `${lengthLabel(length - slot)} too long`, isOver: true }
    : { text: `${lengthLabel(slot - length)} to spare`, isOver: false };
};
export const recentLabel = (days: number): string =>
  days < 7 ? `${days}d ago` : `${Math.round(days / 7)}w ago`;
/**
 * A song's arrangement name and tempo ("Default · 120 bpm · 4/4"; tempo once its options load).
 * Beside a recent-play hint the line has room for less, so the arrangement name gives way first
 * and tempo stays whole (Swift's ViewThatFits).
 */
export const rowFacts = (
  item: PlanItem,
  options: SongOptionSet | undefined,
  besideHint: boolean
): string => {
  const name = item.arrangement?.name ?? "";
  const tempo = tempoLabel(
    options?.arrangements.find(
      (candidate) => candidate.id === item.arrangement?.id
    )
  );
  const parts = [name, tempo].filter((part) => part !== "");
  // The first alone, so opening a song, which reads its tempo, doesn't change its row.
  return (besideHint ? parts.slice(0, 1) : parts).join(" · ");
};
/** Where "Add to section" inserts: after the section's last created item, else after its header. */
export const sectionEnd = (items: PlanItem[], headerId: string): string => {
  const start = items.findIndex((item) => item.id === headerId);
  let end = headerId;
  for (const item of items.slice(start + 1)) {
    if (item.itemType === "header") {
      break;
    }
    if (!isPlaceholderId(item.id)) {
      end = item.id;
    }
  }
  return end;
};

export const editorTitle = (item: PlanItem): string => {
  if (item.song !== null) {
    return "Song";
  }
  return item.itemType === "header" ? "Header" : "Item";
};
