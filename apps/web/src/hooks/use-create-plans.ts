import { createPlansInOrder } from "@pcobooster/client/create-plans";
import type { CreatePlansInput } from "@pcobooster/client/create-plans";
import { openSpotsOnPlans } from "@pcobooster/client/open-spots";
import type { UsualSpot } from "@pcobooster/planning-center-models/usual-staffing";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

interface CreatePlans extends CreatePlansInput {
  /** Spots to open on each plan once they are all made. */
  readonly spots: readonly UsualSpot[];
}

/**
 * Creates a plan on each date and opens its spots, then reads the service type's plans again
 * wherever they are listed, since a failed answer can still have made one.
 */
export const useCreatePlans = () => {
  const queryClient = useQueryClient();
  /** The plan whose spots are being opened, from 1. */
  const [openingOn, setOpeningOn] = useState<number | null>(null);
  const mutation = useMutation({
    mutationFn: async ({ spots, ...input }: CreatePlans) => {
      const result = await createPlansInOrder(productClient, input);
      const unfinished =
        spots.length === 0
          ? []
          : await openSpotsOnPlans(
              productClient,
              {
                serviceTypeId: input.serviceTypeId,
                planIds: result.created.map(({ id }) => id),
                spots,
              },
              setOpeningOn
            );
      return { ...result, unfinished };
    },
    onSettled: (_result, _error, { serviceTypeId }) => {
      setOpeningOn(null);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.plans(serviceTypeId),
      });
      void queryClient.invalidateQueries({ queryKey: ["adjacent-plans"] });
    },
  });
  return { ...mutation, openingOn };
};
