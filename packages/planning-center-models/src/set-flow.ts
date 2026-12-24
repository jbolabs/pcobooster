/**
 * How a plan's songs flow: each song's tempo and key in service order, broken into the runs
 * the band plays without a header between them. Facts for drawing the set, not advice.
 */
import { keyLabelOf } from "@pcobooster/planning-center-models/plan-overview";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

export interface SetFlowSong {
  readonly itemId: string;
  readonly title: string;
  /** "G", or "G to A" when the song modulates; null when the item has no key. */
  readonly keyLabel: string | null;
  readonly bpm: number | null;
  readonly meter: string | null;
  /**
   * How high the tempo sits among the set's, from 0 (slowest) to 1 (fastest); null without a
   * tempo.
   */
  readonly height: number | null;
  /** The song follows the one before it under the same header. */
  readonly continues: boolean;
}

/** Tempos closer together than this don't fill the whole height, so a small change looks small. */
const MIN_TEMPO_SPAN = 40;

const tempoOf = (item: PlanItem): number | null => {
  const bpm = item.arrangement?.bpm ?? null;
  return bpm !== null && bpm > 0 ? bpm : null;
};

/** The plan's songs in order, or none when there is no flow to see: under two known tempos. */
export const setFlow = (items: readonly PlanItem[]): SetFlowSong[] => {
  const songs: { item: PlanItem; continues: boolean }[] = [];
  let continues = false;
  for (const item of items) {
    if (item.itemType === "header") {
      continues = false;
    } else if (item.itemType === "song") {
      songs.push({ item, continues });
      continues = true;
    }
  }
  const tempos = songs.flatMap(({ item }) => tempoOf(item) ?? []);
  if (tempos.length < 2) {
    return [];
  }
  const slowest = Math.min(...tempos);
  const fastest = Math.max(...tempos);
  const span = Math.max(MIN_TEMPO_SPAN, fastest - slowest);
  // A narrow range sits in the middle rather than on the floor.
  const floor = (slowest + fastest - span) / 2;
  return songs.map(({ item, continues: follows }) => {
    const bpm = tempoOf(item);
    return {
      itemId: item.id,
      title: item.title || "Untitled song",
      keyLabel: keyLabelOf(item.key),
      bpm,
      meter: item.arrangement?.meter ?? null,
      height: bpm === null ? null : (bpm - floor) / span,
      continues: follows,
    };
  });
};
