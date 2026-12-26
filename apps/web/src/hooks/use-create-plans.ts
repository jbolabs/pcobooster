import { createPlansInOrder } from "@pcobooster/client/create-plans";
import type { CreatePlansInput } from "@pcobooster/client/create-plans";
import { openSpotsOnPlans } from "@pcobooster/client/open-spots";
import type { UsualSpot } from "@pcobooster/planning-center-models/usual-staffing";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { inTurn } from "@/lib/in-turn";
import { planDaysLabel } from "@/lib/plan-day-label";
import { queryKeys } from "@/lib/query-keys";
import { productClient } from "@/product-client";

interface CreatePlans extends CreatePlansInput {
  /** Spots to open on each plan once they are all made. */
  readonly spots: readonly UsualSpot[];
}

const rereadPlans = (queryClient: QueryClient, serviceTypeId: string) => {
  void queryClient.invalidateQueries({
    queryKey: queryKeys.plans(serviceTypeId),
  });
  void queryClient.invalidateQueries({ queryKey: ["adjacent-plans"] });
};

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
      rereadPlans(queryClient, serviceTypeId);
    },
  });
  return { ...mutation, openingOn };
};

/** Undo for plans just created. The open plan is left first, so it doesn't read as missing. */
export const useTakeBackPlans = () => {
  const queryClient = useQueryClient();
  const router = useRouter();
  return async (
    serviceTypeId: string,
    plans: readonly { readonly id: string; readonly day: string }[]
  ): Promise<void> => {
    const { pathname } = router.state.location;
    if (plans.some(({ id }) => pathname.includes(`/plans/${id}`))) {
      await router.navigate({ to: "/services", replace: true });
    }
    const { failed } = await inTurn(plans, async ({ id: planId }) => {
      await productClient.run((api) =>
        api.catalog.deleteNewPlan({ params: { serviceTypeId, planId } })
      );
    });
    rereadPlans(queryClient, serviceTypeId);
    if (failed.length > 0) {
      const days = planDaysLabel(failed.map(({ day }) => day));
      toast.error(
        `Couldn’t undo ${days}. Delete ${failed.length === 1 ? "it" : "them"} in Planning Center instead.`
      );
    }
  };
};
