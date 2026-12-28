import { positionsToMoveTo } from "@pcobooster/planning-center-models/move-position";
import type { MoveTarget } from "@pcobooster/planning-center-models/move-position";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { ArrowUpDown } from "@pcobooster/ui/icons";

import {
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import { useServiceTypePositions } from "@/hooks/use-service-type-positions";

/** The other positions on their team, in a person's menu. */
export const MovePositionItems = ({
  serviceTypeId,
  group,
  personId,
  positionId,
  onMove,
}: {
  serviceTypeId: string;
  /** Their team as the plan has it. */
  group: TeamPositionGroup;
  personId: string;
  positionId: string;
  onMove: (to: MoveTarget) => void;
}) => {
  const { data: allTeams = [] } = useServiceTypePositions(serviceTypeId, true);
  const targets = positionsToMoveTo(
    group,
    allTeams.find(({ teamId }) => teamId === group.teamId),
    { personId, positionId }
  );
  return targets.length === 0 ? null : (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <ArrowUpDown className="size-3.5" aria-hidden />
        Move to
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-52">
        {targets.map((target) => (
          <DropdownMenuItem
            key={target.id}
            onSelect={() => {
              onMove(target);
            }}
          >
            <span className="min-w-0 flex-1">{target.name}</span>
            {target.openCount === 0 ? null : (
              <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                {target.openCount} open
              </span>
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
};
