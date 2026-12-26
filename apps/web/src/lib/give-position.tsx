import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  addPersonPositionOptions,
  takeBackPosition,
} from "@/hooks/use-person-positions";
import { ReplayMask } from "@/lib/replay-mask";
import { REMOVAL_UNDO_WINDOW_MS } from "@/lib/schedule/held-removals";

export interface PositionGift {
  readonly person: { readonly id: string; readonly fullName: string };
  readonly position: {
    readonly serviceTypeId: string;
    readonly teamId: string;
    readonly teamName: string;
    readonly positionId: string;
    readonly positionName: string;
  };
}

/** Puts someone on a position's list of people, with an Undo that takes them off again. */
export const givePosition = async (
  queryClient: QueryClient,
  { person, position }: PositionGift
): Promise<void> => {
  let assignmentId: string;
  try {
    ({ id: assignmentId } = await queryClient
      .getMutationCache()
      .build(queryClient, addPersonPositionOptions(queryClient, person.id))
      .execute(position));
  } catch {
    // The mutation has said why.
    return;
  }
  toast(
    <>
      <ReplayMask>{person.fullName}</ReplayMask> is now in{" "}
      {position.positionName}
    </>,
    {
      duration: REMOVAL_UNDO_WINDOW_MS,
      action: {
        label: "Undo",
        onClick: () => {
          void takeBackPosition(queryClient, person.id, assignmentId);
        },
      },
    }
  );
};

/**
 * Someone from outside a position was scheduled in it. Offers to put them on its list, so they
 * come up for later plans too. It runs outside any component, because the search they were
 * picked from has closed.
 */
export const offerPosition = (
  queryClient: QueryClient,
  gift: PositionGift
): void => {
  toast(
    <>
      Add <ReplayMask>{gift.person.fullName}</ReplayMask> to{" "}
      {gift.position.positionName} for later plans?
    </>,
    {
      duration: REMOVAL_UNDO_WINDOW_MS,
      action: {
        label: "Add",
        onClick: () => {
          void givePosition(queryClient, gift);
        },
      },
    }
  );
};
