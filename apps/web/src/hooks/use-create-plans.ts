import type {
  CreatedPlan,
  CreatePlanInput,
} from "@pcobooster/contracts/http/catalog";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

interface CreatePlansInput extends Omit<CreatePlanInput, "date"> {
  dates: readonly string[];
}

interface CreatePlansResult {
  created: CreatedPlan[];
  /** Why the date after the created ones has no confirmed plan; later dates were not tried. */
  error: Error | null;
}

const createInOrder = async (
  input: CreatePlansInput,
  created: CreatedPlan[] = []
): Promise<CreatePlansResult> => {
  const { serviceTypeId, source, dates } = input;
  const date = dates[created.length];
  // A plan without times has no date, so repeating it would only pile up undated plans.
  if (date === undefined || created.at(-1)?.hasTimes === false) {
    return { created, error: null };
  }
  try {
    const plan = await productClient.run((api) =>
      api.catalog.createPlan({
        params: { serviceTypeId },
        payload: { date, source },
      })
    );
    return await createInOrder(input, [...created, plan]);
  } catch (error) {
    return {
      created,
      error: error instanceof Error ? error : new Error(String(error)),
    };
  }
};

/**
 * Creates a plan on each date, one request at a time: Planning Center answers a request for
 * several before it has filled them in. Then reads the service type's plans again wherever they
 * are listed, since a failed answer can still have made one.
 */
export const useCreatePlans = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreatePlansInput) => await createInOrder(input),
    onSettled: (_result, _error, { serviceTypeId }) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.plans(serviceTypeId),
      });
      void queryClient.invalidateQueries({ queryKey: ["adjacent-plans"] });
    },
  });
};
