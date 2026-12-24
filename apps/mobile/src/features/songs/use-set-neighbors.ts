import { speculativeQuery } from "@pcobooster/client/query";
import { useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useEffect } from "react";

import { useProductClient } from "../../app-shell/queries";
import {
  useVisibleQuery,
  useVisibleReadSignal,
} from "../../app-shell/visible-queries";
import { planReads } from "../plan/reads";
import { songsReads } from "./reads";
import { setNeighbors, setSongs } from "./set-navigation";

/**
 * The songs before and after this one in the plan the chart was opened from; none outside a
 * plan. The next song's chart loads behind the one on screen, so turning to it never waits.
 */
export const useSetNeighbors = (songId: string, itemId?: string) => {
  const params = useLocalSearchParams<{
    "service-type-id"?: string;
    "plan-id"?: string;
  }>();
  const context = useProductClient();
  const cache = useQueryClient();
  const readSignal = useVisibleReadSignal();
  const serviceTypeId = params["service-type-id"] ?? "";
  const planId = params["plan-id"] ?? "";
  const items = useVisibleQuery({
    ...planReads.items(context, { serviceTypeId, planId }),
    enabled: serviceTypeId !== "" && planId !== "",
  });
  const neighbors = setNeighbors(setSongs(items.data ?? []), songId, itemId);
  const nextSongId = neighbors.next?.songId;
  useEffect(() => {
    if (nextSongId === undefined) {
      return;
    }
    const signal = readSignal();
    void (async () => {
      try {
        await context.scheduler.runSpeculative(async () => {
          await cache.query(
            speculativeQuery(songsReads.chart(context, nextSongId))
          );
        }, signal);
      } catch {
        // The next song's own screen reads again and shows any failure.
      }
    })();
  }, [cache, context, nextSongId, readSignal]);
  return neighbors;
};
