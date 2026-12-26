import { MinusSignIcon, PlusSignIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { TeamPosition } from "@pcobooster/planning-center-models/types";
import { allOpenSlots } from "@pcobooster/planning-center-models/usual-staffing";

import { Button } from "@/components/ui/button";
import { HoverLabel } from "@/components/ui/hover-card";
import { useAdjustNeededPositions } from "@/hooks/use-adjust-needed-positions";

/** How many spots a position has, with one more or one fewer a click away. */
export const NeededSlotsStepper = ({
  serviceTypeId,
  planId,
  position,
}: {
  serviceTypeId: string;
  planId: string;
  position: TeamPosition;
}) => {
  const adjust = useAdjustNeededPositions(serviceTypeId, planId);
  const filled =
    (position.filledConfirmedCount ?? 0) + (position.filledPendingCount ?? 0);
  const open = allOpenSlots(position);
  const total = filled + open;
  const hasOpenSlots = open > 0;
  // Planning Center opens spots only for positions on the team's own list.
  const canAdd =
    hasOpenSlots ||
    position.source === undefined ||
    position.source === "team_position";

  return (
    <div className="border-border bg-background inline-flex h-7 shrink-0 items-center rounded-full border p-0.5">
      <HoverLabel
        label={hasOpenSlots ? "One fewer spot" : "No open spots to remove"}
        side="bottom"
        trigger={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={`Remove an open ${position.name} spot`}
            disabled={!hasOpenSlots}
            onClick={() => {
              adjust(position, "remove");
            }}
          />
        }
      >
        <HugeiconsIcon icon={MinusSignIcon} strokeWidth={2} />
      </HoverLabel>
      <span className="min-w-12 px-1 text-center text-xs font-medium tabular-nums">
        {total} {total === 1 ? "spot" : "spots"}
      </span>
      <HoverLabel
        label={
          canAdd ? "One more spot" : "Not on this team’s list of positions"
        }
        side="bottom"
        trigger={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={`Add an open ${position.name} spot`}
            disabled={!canAdd}
            onClick={() => {
              adjust(position, "add");
            }}
          />
        }
      >
        <HugeiconsIcon icon={PlusSignIcon} strokeWidth={2} />
      </HoverLabel>
    </div>
  );
};
