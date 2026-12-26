import {
  ALL_PLAN_CONTROLS,
  planControls,
} from "@pcobooster/planning-center-models/access";
import { useMemo } from "react";

import { InlineRetry } from "@/components/inline-retry";
import { ReplacePersonDialog } from "@/components/schedule/replace-person-dialog";
import { SeatChoicesSkeleton } from "@/components/schedule/seat-choices";
import { useLeftSpots } from "@/hooks/use-left-spots";
import { usePlanningCenterAccess } from "@/hooks/use-planning-center-access";
import { currentDate } from "@/lib/clock";
import { canReplaceOn } from "@/lib/schedule/upcoming";

/** Replaces someone from their own page, which knows their plan but not yet who else could serve. */
export const ReplaceOnPlanDialog = ({
  person,
  planPersonId,
  positionName,
  serviceTypeId,
  planId,
  onClose,
}: {
  person: { readonly id: string; readonly name: string };
  planPersonId: string;
  positionName: string | undefined;
  serviceTypeId: string;
  planId: string;
  onClose: () => void;
}) => {
  const now = useMemo(() => currentDate(), []);
  const { rows, loading, failure } = useLeftSpots(
    person.id,
    [{ serviceTypeId, planId }],
    now
  );
  const { snapshot } = usePlanningCenterAccess();
  const controls =
    snapshot === null
      ? ALL_PLAN_CONTROLS
      : planControls(snapshot, serviceTypeId);
  const row = rows.find((spot) => spot.planPersonId === planPersonId);
  const seat =
    row === undefined
      ? null
      : {
          serviceTypeId,
          planId,
          dateKey: row.plan.sortDate.toISOString(),
          position: row.position,
        };
  const canReplace =
    seat !== null &&
    canReplaceOn(seat) &&
    controls.canScheduleTeam(seat.position.teamId);
  return (
    <ReplacePersonDialog
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      person={{ name: person.name, personId: person.id, planPersonId }}
      seat={canReplace ? seat : null}
      positionName={positionName}
    >
      {seat === null && loading ? (
        // In the same place as the people it stands for.
        <div className="max-md:px-1 md:-mx-3 md:-mt-3 md:-mb-3">
          <SeatChoicesSkeleton />
        </div>
      ) : null}
      {seat === null && !loading && failure !== null ? (
        <InlineRetry label="Couldn’t load the plan." failure={failure} />
      ) : null}
      {!canReplace && !loading && failure === null ? (
        <p className="text-muted-foreground text-sm max-md:px-4">
          Nobody else can be chosen for this position.
        </p>
      ) : null}
    </ReplacePersonDialog>
  );
};
