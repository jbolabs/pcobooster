import type { PlanItem } from "@pcobooster/planning-center-models/types";

import {
  chordChartLoadFailure,
  useShownSong,
} from "@/hooks/use-chord-chart-song";
import { useFeatureEnabled } from "@/hooks/use-feature-enabled";
import { arrangementWithChart } from "@/lib/practice";
import { savedSongs } from "@/lib/song-page-cache";

/** A read that didn't get through, and the way to try it again. */
export interface LoadFailure {
  readonly error: Error;
  readonly retrying: boolean;
  readonly handleRetry: () => void;
}

/**
 * The arrangement's Lyrics & Chords text, read through the Songs API, when the song has one.
 * When the read fails, the copy this browser saved last stays: a chart on a music stand must
 * not vanish with the connection.
 */
export const useArrangementChart = (item: PlanItem) => {
  const enabled = useFeatureEnabled("chordCharts");
  const songId = enabled ? (item.song?.id ?? null) : null;
  const { data, error, isPending, isFetching, refetch } = useShownSong(songId);
  // Without access or a flag the stage falls back to the plan's chart files.
  const failed =
    data === undefined &&
    error !== null &&
    chordChartLoadFailure(error) === "failed";
  const song = failed && songId !== null ? savedSongs.read(songId)?.data : data;
  const failure: LoadFailure | null =
    failed && song === undefined
      ? {
          error,
          retrying: isFetching,
          handleRetry: () => {
            void refetch();
          },
        }
      : null;
  return {
    arrangement: arrangementWithChart(song, item),
    loading: songId !== null && isPending,
    failure,
  };
};
