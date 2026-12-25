import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";

import { useFeatures } from "../../app-shell/features";
import { useProductClient } from "../../app-shell/queries";
import { useVisibleQuery } from "../../app-shell/visible-queries";
import { usePlanFiles } from "../plan/files/use-plan-files";
import { planReads } from "../plan/reads";
import { savedSetsQuery } from "./saved-sets";
import { TrackPlayer } from "./track-player";
import { practiceTracks } from "./tracks";

/** The plan's item for the song on screen: the one opened, else the song's first place. */
const itemFor = (
  items: readonly PlanItem[],
  songId: string,
  itemId: string | undefined
): PlanItem | undefined =>
  items.find((item) => item.id === itemId && item.song?.id === songId) ??
  items.find((item) => item.song?.id === songId);

const PlanTracks = ({
  serviceTypeId,
  planId,
  songId,
  itemId,
}: {
  serviceTypeId: string;
  planId: string;
  songId: string;
  itemId: string | undefined;
}) => {
  const ids = { serviceTypeId, planId };
  const context = useProductClient();
  const items = useVisibleQuery(planReads.items(context, ids));
  const files = usePlanFiles(ids);
  // With no connection the list comes from the saved set.
  const saved = useQuery(savedSetsQuery(context.scope)).data?.find(
    (set) => set.planId === planId
  );
  const item = itemFor(items.data ?? [], songId, itemId);
  const tracks =
    item === undefined
      ? []
      : practiceTracks(
          files.data?.pages.flatMap((page) => page.files) ?? saved?.files ?? [],
          item
        );
  return tracks.length === 0 ? null : (
    <TrackPlayer ids={ids} key={item?.id} tracks={tracks} />
  );
};

/**
 * The recordings of the song on screen, under its chart. Only for a chart opened from a plan,
 * whose files they are, and behind the `practice` flag.
 */
export const PracticeTracks = ({
  songId,
  itemId,
}: {
  songId: string;
  itemId: string | undefined;
}) => {
  const { practice } = useFeatures();
  const params = useLocalSearchParams<{
    "service-type-id"?: string;
    "plan-id"?: string;
  }>();
  const serviceTypeId = params["service-type-id"];
  const planId = params["plan-id"];
  return !practice ||
    serviceTypeId === undefined ||
    planId === undefined ? null : (
    <PlanTracks
      itemId={itemId}
      planId={planId}
      serviceTypeId={serviceTypeId}
      songId={songId}
    />
  );
};
