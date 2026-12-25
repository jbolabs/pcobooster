import { positionsWithFewerOpen } from "@pcobooster/planning-center-models/open-seats";
import type { OpenRosterSeat } from "@pcobooster/planning-center-models/open-seats";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

const NOTICE_MS = 20_000;

interface PlanRef {
  serviceTypeId: string;
  planId: string;
}

/** Positions on one plan that people were taken off again, and the plan before they were added. */
export interface UndoneSeats extends PlanRef {
  before: readonly TeamPositionGroup[];
  seats: readonly Pick<
    OpenRosterSeat,
    "teamId" | "positionId" | "positionName"
  >[];
}

export const cachedPositions = (
  queryClient: QueryClient,
  { serviceTypeId, planId }: PlanRef
) =>
  queryClient.getQueryData<TeamPositionGroup[]>(
    queryKeys.teamPositions(serviceTypeId, planId, null)
  );

const readPositions = async ({ serviceTypeId, planId }: PlanRef) =>
  await productClient.run((api) =>
    api.catalog.teamPositions({ params: { serviceTypeId, planId }, query: {} })
  );

/**
 * After Undo takes people off, says which positions have fewer open spots than before they were
 * added. Planning Center doesn't document whether removing someone reopens their spot, and its
 * API can't add one back to a position with none left, so the leader has to.
 */
export const checkOpenSpots = async (
  plans: readonly UndoneSeats[],
  read: typeof readPositions = readPositions
): Promise<void> => {
  try {
    const fewer = await Promise.all(
      plans.map(async ({ before, seats, ...plan }) =>
        positionsWithFewerOpen(before, await read(plan), seats)
      )
    );
    const names = [...new Set(fewer.flat())];
    if (names.length > 0) {
      toast.warning(`Check open spots: ${names.join(", ")}`, {
        description:
          "Planning Center shows fewer than before you added people. Add them again there if you still need them.",
        duration: NOTICE_MS,
      });
    }
  } catch {
    toast.warning("Couldn’t check that the open spots came back", {
      description: "Look at the plan in Planning Center.",
      duration: NOTICE_MS,
    });
  }
};
