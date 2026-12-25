import type { ProductClient } from "@pcobooster/client/product-client";
import type {
  CreatedPlan,
  CreatePlanInput,
} from "@pcobooster/contracts/http/catalog";

export interface CreatePlansInput extends Omit<CreatePlanInput, "date"> {
  readonly dates: readonly string[];
}

export interface CreatePlansResult {
  readonly created: readonly CreatedPlan[];
  /** Why the date after the created ones has no confirmed plan; later dates were not tried. */
  readonly error: Error | null;
}

/**
 * Creates a plan on each date, one request at a time: Planning Center answers a request for
 * several before it has filled them in. Stops at the first date that fails.
 */
export const createPlansInOrder = async (
  client: Pick<ProductClient, "run">,
  input: CreatePlansInput,
  created: readonly CreatedPlan[] = []
): Promise<CreatePlansResult> => {
  const { serviceTypeId, source, dates } = input;
  const date = dates[created.length];
  // A plan without times has no date, so repeating it would only pile up undated plans.
  if (date === undefined || created.at(-1)?.hasTimes === false) {
    return { created, error: null };
  }
  try {
    const plan = await client.run((api) =>
      api.catalog.createPlan({
        params: { serviceTypeId },
        payload: { date, source },
      })
    );
    return await createPlansInOrder(client, input, [...created, plan]);
  } catch (error) {
    return {
      created,
      error: error instanceof Error ? error : new Error(String(error)),
    };
  }
};
