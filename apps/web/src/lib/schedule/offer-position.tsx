import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { addPersonPositionOptions } from "@/hooks/use-person-positions";
import { ReplayMask } from "@/lib/replay-mask";
import { REMOVAL_UNDO_WINDOW_MS } from "@/lib/schedule/held-removals";

interface PositionOffer {
  readonly person: { readonly id: string; readonly fullName: string };
  readonly position: {
    readonly serviceTypeId: string;
    readonly teamId: string;
    readonly teamName: string;
    readonly positionId: string;
    readonly positionName: string;
  };
}

/**
 * Someone from outside a position was scheduled in it. Offers to put them on its list, so they
 * come up for later plans too. It runs outside any component, because the search they were
 * picked from has closed.
 */
export const offerPosition = (
  queryClient: QueryClient,
  { person, position }: PositionOffer
): void => {
  const name = <ReplayMask>{person.fullName}</ReplayMask>;
  const addToPosition = async () => {
    try {
      await queryClient
        .getMutationCache()
        .build(queryClient, addPersonPositionOptions(queryClient, person.id))
        .execute(position);
    } catch {
      // The mutation has said why.
      return;
    }
    toast(
      <>
        {name} is now in {position.positionName}
      </>
    );
  };
  toast(
    <>
      Add {name} to {position.positionName} for later plans?
    </>,
    {
      duration: REMOVAL_UNDO_WINDOW_MS,
      action: {
        label: "Add",
        onClick: () => {
          void addToPosition();
        },
      },
    }
  );
};
