import { MinusSignIcon, PlusSignIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { TeamPosition } from "@pcobooster/planning-center-models/types";
import { allOpenSlots } from "@pcobooster/planning-center-models/usual-staffing";

import { Button } from "@/components/ui/button";
import { HoverLabel } from "@/components/ui/hover-card";
import { useAdjustNeededPositions } from "@/hooks/use-adjust-needed-positions";

/** A position's filled and total slots, with one more or one fewer open slot a click away. */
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
        label={hasOpenSlots ? "One fewer open slot" : "No open slots to remove"}
        side="bottom"
        trigger={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={`Remove an open ${position.name} slot`}
            disabled={!hasOpenSlots}
            onClick={() => {
              adjust(position, "remove");
            }}
          />
        }
      >
        <HugeiconsIcon icon={MinusSignIcon} strokeWidth={2} />
      </HoverLabel>
      <span
        className="min-w-8 px-1 text-center text-xs font-medium tabular-nums"
        aria-label={`${filled} of ${total} filled`}
      >
        {filled}/{total}
      </span>
      <HoverLabel
        label={
          canAdd ? "One more open slot" : "Not on this team’s list of positions"
        }
        side="bottom"
        trigger={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={`Add an open ${position.name} slot`}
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
