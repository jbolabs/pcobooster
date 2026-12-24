/**
 * Practice in the browser: an item's rehearsal files, and whether its chart shows as Planning
 * Center's PDF or as text. The rules shared with the iOS app live in
 * `@pcobooster/planning-center-models/practice`.
 */
import type { PlanFile } from "@pcobooster/contracts/http/plan-files";
import { parseKey } from "@pcobooster/planning-center-models/chord-chart-chords";
import type { ChartMode } from "@pcobooster/planning-center-models/practice";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

import { fileBelongsToItem, sectionPlanFiles } from "@/lib/plan-files";

export interface PracticeFiles {
  /** Charts and lead sheets, generated chord chart first. */
  readonly charts: readonly PlanFile[];
  /** Recordings, then rehearsal mixes (the full mix before its parts). */
  readonly tracks: readonly PlanFile[];
  /** Videos and linked videos. */
  readonly videos: readonly PlanFile[];
  /** Everything else, such as Word documents. */
  readonly other: readonly PlanFile[];
}

/** The item's files by what a musician does with them. */
export const practiceFiles = (
  files: readonly PlanFile[],
  item: PlanItem
): PracticeFiles => {
  const sections = sectionPlanFiles(
    files.filter((file) => fileBelongsToItem(file, item))
  );
  const section = (name: (typeof sections)[number]["section"]) =>
    sections.find((entry) => entry.section === name)?.files ?? [];
  return {
    charts: section("charts"),
    tracks: [...section("audio"), ...section("mix")],
    videos: section("video"),
    other: section("other"),
  };
};

/** An arrangement key Planning Center renders a chord chart PDF for. */
export interface ChartKey {
  readonly id: string;
  readonly startingKey: string | null;
}

/**
 * What the chart area shows: Planning Center's own PDF (a key's chord chart, or the lyric
 * sheet when `keyId` is null), or the chart drawn as text, for what Services doesn't render.
 */
export type ChartView =
  | { readonly kind: "pdf"; readonly keyId: string | null }
  | { readonly kind: "text"; readonly reason: "capo" | "key" | "numbers" };

const sameKey = (left: string | null, right: string | null): boolean => {
  const a = parseKey(left);
  const b = parseKey(right);
  return a !== null && b !== null && a.pitch === b.pitch && a.minor === b.minor;
};

/**
 * Planning Center's PDF whenever it renders one: the lyric sheet, the plan's key, or another key
 * on the arrangement. Services renders only saved keys, and no capo, so a key the arrangement
 * lacks or a capo falls back to the text chart. Numbers are always text.
 */
export const chartView = ({
  mode,
  keys,
  planKeyId,
  chosenKey,
  capo,
}: {
  readonly mode: ChartMode;
  readonly keys: readonly ChartKey[];
  readonly planKeyId: string | null;
  readonly chosenKey: string | undefined;
  readonly capo: number;
}): ChartView => {
  if (mode === "lyrics") {
    return { kind: "pdf", keyId: null };
  }
  if (mode === "numbers") {
    return { kind: "text", reason: "numbers" };
  }
  if (capo > 0) {
    return { kind: "text", reason: "capo" };
  }
  const planKey = keys.find((key) => key.id === planKeyId);
  if (chosenKey === undefined && planKey !== undefined) {
    return { kind: "pdf", keyId: planKey.id };
  }
  const wanted = chosenKey ?? planKey?.startingKey ?? null;
  const match = keys.find((key) => sameKey(key.startingKey, wanted));
  return match === undefined
    ? { kind: "text", reason: "key" }
    : { kind: "pdf", keyId: match.id };
};

/** The audio transport's state, including terminal failures that disable stale controls. */
export interface PlaybackState {
  readonly status: "idle" | "loading" | "ready" | "failed";
  readonly playing: boolean;
  readonly time: number;
  readonly duration: number;
}

export const STOPPED_RECORDING: PlaybackState = {
  status: "idle",
  playing: false,
  time: 0,
  duration: 0,
};
export const RECORDING_FAILURE: PlaybackState = {
  ...STOPPED_RECORDING,
  status: "failed",
};
