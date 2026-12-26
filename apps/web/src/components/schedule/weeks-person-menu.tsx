import type {
  FilledPositionPerson,
  TeamPosition,
} from "@pcobooster/planning-center-models/types";
import { Link } from "@tanstack/react-router";
import { CalendarSearch } from "lucide-react";
import type { ComponentProps } from "react";
import { toast } from "sonner";

import { getPlanPersonStatusValue } from "@/components/schedule/plan-person-status";
import { PlanPersonStatusMenu } from "@/components/schedule/plan-person-status-menu";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { planSlotLink } from "@/lib/schedule-navigation";

/** What to do about someone scheduled: change their status, or open their position. */
export const WeeksPersonMenu = ({
  serviceTypeId,
  planId,
  position,
  person,
  trigger,
}: {
  serviceTypeId: string;
  planId: string;
  position: TeamPosition;
  person: FilledPositionPerson;
  /** What opens the menu; the status itself when absent. */
  trigger?: ComponentProps<typeof PlanPersonStatusMenu>["trigger"];
}) => (
  <PlanPersonStatusMenu
    planPersonId={person.planPersonId}
    currentStatus={getPlanPersonStatusValue(person)}
    serviceTypeId={serviceTypeId}
    personId={person.personId}
    personName={person.name}
    planId={planId}
    teamId={position.teamId}
    positionId={position.id}
    onError={(message) => {
      toast.error(message);
    }}
    trigger={trigger}
  >
    <DropdownMenuItem
      render={
        <Link
          {...planSlotLink({
            serviceTypeId,
            planId,
            view: "assign",
            teamId: position.teamId,
            positionId: position.id,
          })}
        />
      }
    >
      <CalendarSearch className="size-3.5" aria-hidden />
      Open in Lineup
    </DropdownMenuItem>
  </PlanPersonStatusMenu>
);
