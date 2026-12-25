import type { ChordChartArrangement } from "@pcobooster/contracts/http/chord-charts";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { createChordChartSongQueryOptions } from "@/hooks/use-chord-chart-song";

export interface SetChart {
  readonly item: PlanItem;
  /** Null when the song has no text chart to print. */
  readonly arrangement: ChordChartArrangement | null;
}

/** Reads every song's chart in the plan's order, for printing the set. */
export const useSetCharts = (items: readonly PlanItem[]) => {
  const queryClient = useQueryClient();
  const [charts, setCharts] = useState<readonly SetChart[] | null>(null);
  const [loading, setLoading] = useState(false);

  const read = async (item: PlanItem): Promise<SetChart> => {
    if (item.song === null) {
      return { item, arrangement: null };
    }
    const { arrangements } = await queryClient.query(
      createChordChartSongQueryOptions(item.song.id)
    );
    const arrangement = arrangements.find(
      (candidate) => candidate.id === item.arrangement?.id
    );
    return {
      item,
      arrangement:
        arrangement === undefined || arrangement.chordChart.trim() === ""
          ? null
          : arrangement,
    };
  };

  const songs = items.filter((item) => item.itemType === "song");

  const load = async () => {
    setLoading(true);
    try {
      setCharts(await Promise.all(songs.map(read)));
    } catch {
      toast.error("Couldn’t load every chart. Try again.");
    }
    setLoading(false);
  };

  return {
    charts,
    loading,
    load,
    clear: () => {
      setCharts(null);
    },
  };
};
