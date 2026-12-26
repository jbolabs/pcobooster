import { withSongsPlaced } from "@pcobooster/planning-center-models/song-place";
import type { PlacedService } from "@pcobooster/planning-center-models/song-place";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import type { QueryClient } from "@tanstack/react-query";

import { createPlanTimesQueryOptions } from "@/hooks/use-plan-times";
import { productClient } from "@/product-client";

/** The plan's times, or none when they can't be read: its order then counts as one service. */
export const planTimesOf = async (
  queryClient: QueryClient,
  serviceTypeId: string,
  planId: string
) => {
  try {
    return await queryClient.query(
      createPlanTimesQueryOptions(serviceTypeId, planId)
    );
  } catch {
    return [];
  }
};

/**
 * Moves songs just created, which Planning Center puts at the very end, to where they will be
 * sung. Reads the order first, because the move sends the whole of it and the page may be old.
 * False when they are still at the end.
 */
export const placeAddedSongs = async (
  queryClient: QueryClient,
  { serviceTypeId, planId }: { serviceTypeId: string; planId: string },
  added: readonly PlanItem[],
  place: Omit<PlacedService, "times">
): Promise<boolean> => {
  if (added.length === 0) {
    return true;
  }
  const params = { serviceTypeId, planId };
  const addedIds = new Set(added.map(({ id }) => id));
  try {
    const [items, times] = await Promise.all([
      productClient.run((api) => api.planItems.list({ params })),
      planTimesOf(queryClient, serviceTypeId, planId),
    ]);
    const order = items.map(({ id }) => id);
    const sequence = withSongsPlaced(
      items.filter(({ id }) => !addedIds.has(id)),
      added,
      { ...place, times }
    ).map(({ id }) => id);
    if (sequence.some((id, index) => id !== order[index])) {
      await productClient.run((api) =>
        api.planItems.reorder({ params, payload: { sequence } })
      );
    }
    return true;
  } catch {
    return false;
  }
};
