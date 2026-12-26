import type { MoveTarget } from "@pcobooster/planning-center-models/move-position";
import type { TeamPosition } from "@pcobooster/planning-center-models/types";
import type { QueryClient } from "@tanstack/react-query";

import { moveWithUndo } from "@/lib/schedule/unschedule-with-undo";

/** Puts someone on another position of the team they are on that day, with Undo. */
export const moveOnPlan = async (
  queryClient: QueryClient,
  {
    serviceTypeId,
    planId,
    from: { teamId, teamName },
    person: { planPersonId, personId, name },
  }: {
    serviceTypeId: string;
    planId: string;
    from: Pick<TeamPosition, "teamId" | "teamName">;
    person: { planPersonId: string; personId: string; name: string };
  },
  to: Pick<MoveTarget, "id" | "name">
): Promise<void> => {
  await moveWithUndo(
    queryClient,
    {
      planPersonId,
      personId,
      to: {
        serviceTypeId,
        planId,
        teamId,
        teamName: teamName ?? "",
        positionId: to.id,
        positionName: to.name,
      },
    },
    name
  );
};
