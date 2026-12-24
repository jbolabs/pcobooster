import type { CreatePlanInput } from "@pcobooster/contracts/http/catalog";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

/** Creates a plan, then reads the service type's plans again wherever they are listed. */
export const useCreatePlan = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ serviceTypeId, ...payload }: CreatePlanInput) =>
      await productClient.run((api) =>
        api.catalog.createPlan({ params: { serviceTypeId }, payload })
      ),
    // A failed answer can still have made the plan.
    onSettled: (_created, _error, { serviceTypeId }) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.plans(serviceTypeId),
      });
      void queryClient.invalidateQueries({ queryKey: ["adjacent-plans"] });
    },
  });
};
