import { ranLength } from "@pcobooster/planning-center-models/plan-item-cues";
import { arrangementLabelOf } from "@pcobooster/planning-center-models/plan-item-labels";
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
/** A song's arrangement name and tempo: "Acoustic · 120 bpm · 4/4". */
export const rowFacts = (item: PlanItem, options?: SongOptionSet): string =>
  [
    arrangementLabelOf(item),
    tempoLabel(
      options?.arrangements.find(
        (candidate) => candidate.id === item.arrangement?.id
      )
    ),
  ]
    .filter((part) => part !== "")
    .join(" · ");
/**
 * The one line under a row's title, the most telling part first, as it is cut to fit: "2w ago"
 * for a song sung shortly before this plan or "New", "New to 4 of 11", which opening the song
 * explains, then the arrangement and the description.
 */
export const rowLine = (
  item: PlanItem,
  {
    recent,
    isNew,
    newcomers,
  }: {
    recent: number | null;
    isNew: boolean;
    newcomers:
      | { readonly people: readonly unknown[]; readonly total: number }
      | undefined;
  }
): string => {
  const [firstLine = ""] = item.description.trim().split("\n");
  return [
    recent === null ? "" : recentLabel(recent),
    recent === null && isNew ? "New" : "",
    newcomers === undefined
      ? ""
      : `New to ${newcomers.people.length} of ${newcomers.total}`,
    arrangementLabelOf(item),
    firstLine,
  ]
    .filter((part) => part !== "")
    .join(" · ");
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
