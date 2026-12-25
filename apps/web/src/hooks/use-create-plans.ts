import { createPlansInOrder } from "@pcobooster/client/create-plans";
import type { CreatePlansInput } from "@pcobooster/client/create-plans";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

/**
 * Creates a plan on each date, then reads the service type's plans again wherever they are
 * listed, since a failed answer can still have made one.
 */
export const useCreatePlans = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreatePlansInput) =>
      await createPlansInOrder(productClient, input),
    onSettled: (_result, _error, { serviceTypeId }) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.plans(serviceTypeId),
      });
      void queryClient.invalidateQueries({ queryKey: ["adjacent-plans"] });
    },
  });
};
