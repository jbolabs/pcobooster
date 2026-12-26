import { failureMessage } from "@pcobooster/client/product-client";
import { openBeyondDeclines } from "@pcobooster/planning-center-models/open-seats";
import type { TeamPosition } from "@pcobooster/planning-center-models/types";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { closeSpotsMutationOptions } from "@/lib/needed-positions-mutation";
import type { CloseSpotsInput } from "@/lib/needed-positions-mutation";
import { holdWithUndo } from "@/lib/schedule/hold-with-undo";
import { productClient } from "@/product-client";

/**
 * The open spots nobody needs to take when a position is done: the ones usually left open too,
 * or one of those would show in their place. A decline still to cover keeps its own.
 */
export const spotsToClose = (position: TeamPosition): number =>
  openBeyondDeclines(position) === 0
    ? 0
    : openBeyondDeclines(position) + (position.usuallyOpenCount ?? 0);

/** Closing leaves whoever is already on the position there. */
export const noOneNeededLabel = ({
  filledPeople = [],
}: TeamPosition): string =>
  filledPeople.length === 0 ? "No one needed" : "No one else needed";

const closeSpots = async ({
  serviceTypeId,
  planId,
  position,
  count,
}: CloseSpotsInput) =>
  await productClient.run((api) =>
    api.neededPositions.adjust({
      params: { serviceTypeId, planId },
      payload: {
        teamId: position.teamId,
        positionName: position.name,
        change: "remove",
        count,
      },
    })
  );

/**
 * Closes a position's open spots on screen now, and in Planning Center once the undo window
 * passes, so Undo never has to open them again.
 */
export const closeSpotsWithUndo = (
  queryClient: QueryClient,
  input: CloseSpotsInput,
  /** How the page names the plan's day. */
  date: string
): void => {
  const { serviceTypeId, planId, position } = input;
  holdWithUndo(
    `open-spots:${planId}:${position.teamId}:${position.id}`,
    `${noOneNeededLabel(position)} on ${position.name}, ${date}`,
    async (undone) => {
      try {
        await queryClient
          .getMutationCache()
          .build(
            queryClient,
            closeSpotsMutationOptions(
              queryClient,
              { serviceTypeId, planId },
              undone,
              closeSpots
            )
          )
          .execute(input);
      } catch (error) {
        toast.error(
          error instanceof Error
            ? failureMessage(error, "Couldn’t close the spot.")
            : "Couldn’t close the spot."
        );
      }
    }
  );
};
