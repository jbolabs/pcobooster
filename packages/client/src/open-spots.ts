import type { ProductClient } from "@pcobooster/client/product-client";
import { MAX_POSITIONS_PER_OPEN } from "@pcobooster/contracts/http/needed-positions";
import { countSpots } from "@pcobooster/planning-center-models/usual-staffing";
import type { UsualSpot } from "@pcobooster/planning-center-models/usual-staffing";

interface PlanParams {
  readonly serviceTypeId: string;
  readonly planId: string;
}

export interface OpenSpotsResult {
  /** The records made, for `closeSpots` to take back. */
  readonly openedIds: readonly string[];
  /** How many spots those are. A position that already had some isn't counted. */
  readonly openedCount: number;
  /** The positions that weren't opened, or aren't known to be; asking for them again is safe. */
  readonly failed: readonly UsualSpot[];
}

const batchesOf = <Item>(items: readonly Item[]): Item[][] =>
  Array.from(
    { length: Math.ceil(items.length / MAX_POSITIONS_PER_OPEN) },
    (_, index) =>
      items.slice(
        index * MAX_POSITIONS_PER_OPEN,
        (index + 1) * MAX_POSITIONS_PER_OPEN
      )
  );

/**
 * Opens spots on a plan, a few positions to a request so that each stays within Planning
 * Center's limits. A request that fails stops there: the rest were not tried.
 */
export const openSpots = async (
  client: Pick<ProductClient, "run">,
  params: PlanParams,
  spots: readonly UsualSpot[]
): Promise<OpenSpotsResult> => {
  const [batch, ...later] = batchesOf(spots);
  if (batch === undefined) {
    return { openedIds: [], openedCount: 0, failed: [] };
  }
  try {
    const { opened, failedPositionIds } = await client.run((api) =>
      api.neededPositions.open({ params, payload: { positions: batch } })
    );
    const openedPositions = new Set(opened.map(({ positionId }) => positionId));
    const failedPositions = new Set(failedPositionIds);
    const rest = await openSpots(client, params, later.flat());
    return {
      openedIds: [...opened.map(({ id }) => id), ...rest.openedIds],
      openedCount:
        countSpots(
          batch.filter(({ positionId }) => openedPositions.has(positionId))
        ) + rest.openedCount,
      failed: [
        ...batch.filter(({ positionId }) => failedPositions.has(positionId)),
        ...rest.failed,
      ],
    };
  } catch {
    return { openedIds: [], openedCount: 0, failed: spots };
  }
};

interface PlansToOpen {
  readonly serviceTypeId: string;
  readonly planIds: readonly string[];
  readonly spots: readonly UsualSpot[];
}

/**
 * Opens the same spots on several plans and returns the plans that didn't get them all. One plan
 * at a time, since together they would pass Planning Center's limits; a plan that fails doesn't
 * stop the next. `onPlan` hears which plan is next, from 1.
 */
export const openSpotsOnPlans = async (
  client: Pick<ProductClient, "run">,
  { serviceTypeId, planIds, spots }: PlansToOpen,
  onPlan?: (number: number) => void,
  results: readonly OpenSpotsResult[] = []
): Promise<string[]> => {
  const planId = planIds[results.length];
  if (planId === undefined) {
    return planIds.filter((_, index) => results[index].failed.length > 0);
  }
  onPlan?.(results.length + 1);
  const result = await openSpots(client, { serviceTypeId, planId }, spots);
  return await openSpotsOnPlans(
    client,
    { serviceTypeId, planIds, spots },
    onPlan,
    [...results, result]
  );
};

/** Takes back what `openSpots` made. */
export const closeSpots = async (
  client: Pick<ProductClient, "run">,
  params: PlanParams,
  openedIds: readonly string[]
): Promise<void> => {
  const [batch, ...later] = batchesOf(openedIds);
  if (batch === undefined) {
    return;
  }
  await client.run((api) =>
    api.neededPositions.close({
      params,
      payload: { neededPositionIds: batch },
    })
  );
  await closeSpots(client, params, later.flat());
};
