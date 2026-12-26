import { failureMessage } from "@pcobooster/client/product-client";
import type { TeamPosition } from "@pcobooster/planning-center-models/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { neededPositionsMutationOptions } from "@/lib/needed-positions-mutation";
import { REMOVAL_UNDO_WINDOW_MS } from "@/lib/schedule/held-removals";
import { productClient } from "@/product-client";

const isEmpty = ({
  filledConfirmedCount = 0,
  filledPendingCount = 0,
}: TeamPosition): boolean => filledConfirmedCount + filledPendingCount === 0;

/** Open-slot edits share the sidebar cache and run in order for this plan. */
export const useAdjustNeededPositions = (
  serviceTypeId: string,
  planId: string
) => {
  const queryClient = useQueryClient();
  const { mutate } = useMutation(
    neededPositionsMutationOptions(
      queryClient,
      serviceTypeId,
      planId,
      async ({ position, change }) =>
        await productClient.run((api) =>
          api.neededPositions.adjust({
            params: { serviceTypeId, planId },
            payload: {
              teamId: position.teamId,
              positionName: position.name,
              change,
            },
          })
        ),
      {
        onError: (failure) => {
          toast.error(failureMessage(failure, "Couldn’t update open slots."));
        },
        // A position with no one on it and nothing open is no longer on the plan.
        onClosed: (position) => {
          if (!isEmpty(position)) {
            return;
          }
          toast(`${position.name} is off this plan`, {
            duration: REMOVAL_UNDO_WINDOW_MS,
            action: {
              label: "Undo",
              onClick: () => {
                mutate({ position, change: "add" });
              },
            },
          });
        },
      }
    )
  );
  return (position: TeamPosition, change: "add" | "remove") => {
    mutate({ position, change });
  };
};
