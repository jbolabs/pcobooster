import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { useQuery } from "@tanstack/react-query";

import { createChordChartSongQueryOptions } from "@/hooks/use-chord-chart-song";
import { useFeatureEnabled } from "@/hooks/use-feature-enabled";

/** The arrangement's Lyrics & Chords text, read through the Songs API, when the song has one. */
export const useArrangementChart = (item: PlanItem) => {
  const enabled = useFeatureEnabled("chordCharts");
  const songId = item.song?.id ?? null;
  const query = useQuery({
    ...createChordChartSongQueryOptions(songId ?? ""),
    enabled: enabled && songId !== null,
  });
  const arrangement =
    query.data?.arrangements.find(
      (candidate) => candidate.id === item.arrangement?.id
    ) ?? null;
  const hasChart = arrangement !== null && arrangement.chordChart.trim() !== "";
  return {
    arrangement: hasChart ? arrangement : null,
    // Without access or a flag the stage falls back to the plan's chart files.
    loading: enabled && songId !== null && query.isPending,
  };
};
