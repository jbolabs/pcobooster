import type { PlanItem } from "@pcobooster/planning-center-models/types";

import {
  chordChartLoadFailure,
  useShownSong,
} from "@/hooks/use-chord-chart-song";
import { useFeatureEnabled } from "@/hooks/use-feature-enabled";
import { loadFailureOf } from "@/lib/load-failure";
import { arrangementWithChart } from "@/lib/practice";
import { savedSongs } from "@/lib/song-page-cache";

/**
 * The arrangement's Lyrics & Chords text, read through the Songs API, when the song has one.
 * When the read fails, the copy this browser saved last stays: a chart on a music stand must
 * not vanish with the connection.
 */
export const useArrangementChart = (item: PlanItem) => {
  const enabled = useFeatureEnabled("chordCharts");
  const songId = enabled ? (item.song?.id ?? null) : null;
  const query = useShownSong(songId);
  // Without access or a flag the stage falls back to the plan's chart files.
  const missing =
    query.error !== null && chordChartLoadFailure(query.error) !== "failed";
  const failure = missing ? null : loadFailureOf([query]);
  const song =
    failure !== null && songId !== null
      ? savedSongs.read(songId)?.data
      : query.data;
  return {
    arrangement: arrangementWithChart(song, item),
    loading: songId !== null && query.isPending,
    failure: song === undefined ? failure : null,
  };
};
