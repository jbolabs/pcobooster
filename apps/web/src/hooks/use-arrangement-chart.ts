import { arrangementClick } from "@pcobooster/planning-center-models/click";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { useMemo } from "react";

import { useShownSong } from "@/hooks/use-chord-chart-song";
import { useFeatureEnabled } from "@/hooks/use-feature-enabled";
import { arrangementWithChart } from "@/lib/practice";

/** The arrangement's Lyrics & Chords text, read through the Songs API, when the song has one. */
export const useArrangementChart = (item: PlanItem | null) => {
  const enabled = useFeatureEnabled("chordCharts");
  const songId = enabled ? (item?.song?.id ?? null) : null;
  const query = useShownSong(songId);
  // The tempo counts even when the arrangement has no chart text.
  const timed = query.data?.arrangements.find(
    (candidate) => candidate.id === item?.arrangement?.id
  );
  const bpm = timed?.bpm ?? null;
  const meter = timed?.meter ?? null;
  const click = useMemo(() => arrangementClick({ bpm, meter }), [bpm, meter]);
  return {
    arrangement: item === null ? null : arrangementWithChart(query.data, item),
    /** The tempo to play, when Planning Center has one. */
    click,
    // Without access or a flag the stage falls back to the plan's chart files.
    loading: songId !== null && query.isPending,
  };
};
