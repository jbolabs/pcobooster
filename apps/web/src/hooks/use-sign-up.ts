import { failureMessage } from "@pcobooster/client/product-client";
import type { OpenSpot } from "@pcobooster/contracts/http/my-schedule";
import { formatPlanDate } from "@pcobooster/planning-center-models/service-plans";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import type { SignupSpot } from "@/hooks/use-my-open-spots";
import { myScheduledServicesKey } from "@/hooks/use-my-scheduled-services";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { settleScheduleMutationQueries } from "@/hooks/use-schedule-cache-optimism";
import { queryKeys, scheduleMutationKey } from "@/lib/query-keys";
import { productClient } from "@/product-client";

/**
 * Takes an open spot. Someone else may have just taken it, so nothing moves until Planning
 * Center agrees; then the spot leaves the list as the service joins the schedule.
 */
export const useSignUp = () => {
  const queryClient = useQueryClient();
  const timeZone = useOrganizationTimeZone();
  return useMutation({
    mutationKey: scheduleMutationKey,
    mutationFn: async ({ id, planId, signup }: SignupSpot) =>
      await productClient.run((api) =>
        api.mySchedule.signUp({
          params: { signupId: signup.id, spotId: id },
          payload: { serviceTypeId: signup.serviceTypeId, planId },
        })
      ),
    onSuccess: async (_result, { id, planId, signup, sortDate }) => {
      settleScheduleMutationQueries(queryClient, {
        serviceTypeId: signup.serviceTypeId,
        planId,
      });
      await queryClient.refetchQueries({ queryKey: myScheduledServicesKey() });
      const queryKey = queryKeys.openSpots(signup.id);
      queryClient.setQueryData<OpenSpot[]>(queryKey, (spots) =>
        spots?.filter((spot) => spot.id !== id)
      );
      void queryClient.invalidateQueries({ queryKey });
      // The service joins a list further up, usually out of sight.
      toast(`You’re serving ${formatPlanDate(sortDate, timeZone)}`);
    },
    onError: (error, { signup }) => {
      toast.error(
        failureMessage(error, "Planning Center didn’t sign you up. Try again.")
      );
      void queryClient.invalidateQueries({
        queryKey: queryKeys.openSpots(signup.id),
      });
    },
  });
};
