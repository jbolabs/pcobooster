import type { PlanItem } from "@pcobooster/planning-center-models/types";

import { useShownSong } from "@/hooks/use-chord-chart-song";
import { useFeatureEnabled } from "@/hooks/use-feature-enabled";
import { arrangementWithChart } from "@/lib/practice";

/** The arrangement's Lyrics & Chords text, read through the Songs API, when the song has one. */
export const useArrangementChart = (item: PlanItem) => {
  const enabled = useFeatureEnabled("chordCharts");
  const songId = enabled ? (item.song?.id ?? null) : null;
  const query = useShownSong(songId);
  return {
    arrangement: arrangementWithChart(query.data, item),
    // Without access or a flag the stage falls back to the plan's chart files.
    loading: songId !== null && query.isPending,
  };
};
