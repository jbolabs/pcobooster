import type { PeopleDashboardMonthDay } from "@pcobooster/contracts/http/people-schemas";
import { serviceTypeAbilities } from "@pcobooster/planning-center-models/access";
import { ArrowLeftRight } from "@pcobooster/ui/icons";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import {
  commitmentDot,
  commitmentDotClassName,
  commitmentStatusLabel,
  isConfirmedStatus,
} from "@/components/people/calendar";
import { ReplaceOnPlanDialog } from "@/components/people/replace-on-plan-dialog";
import { PlanPersonStatusMenu } from "@/components/schedule/plan-person-status-menu";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { usePlanningCenterAccess } from "@/hooks/use-planning-center-access";
import { parsePlanRoute } from "@/lib/app-routes";
import { declineWithUndo } from "@/lib/schedule/unschedule-with-undo";
import { cn } from "@/lib/utils";

/** Someone's answer for a day; one still ahead can be changed here by whoever schedules it. */
export const CommitmentStatus = ({
  entry,
  person,
  isPast,
}: {
  entry: PeopleDashboardMonthDay;
  person: { readonly id: string; readonly name: string };
  isPast: boolean;
}) => {
  const queryClient = useQueryClient();
  const { snapshot, demo } = usePlanningCenterAccess();
  const [replacing, setReplacing] = useState(false);
  const { planPersonId, planUrl } = entry;
  const plan = planUrl === undefined ? null : parsePlanRoute(planUrl);
  const canChange =
    !isPast &&
    !demo &&
    plan !== null &&
    snapshot !== null &&
    serviceTypeAbilities(snapshot, plan.serviceTypeId).scheduleLedTeams;
  if (planPersonId === undefined || !canChange) {
    return (
      <span className="text-muted-foreground flex shrink-0 items-center gap-1.5 text-xs">
        <span
          aria-hidden
          className={cn(
            "size-2 rounded-full",
            commitmentDotClassName[commitmentDot(entry.kind, entry.status)]
          )}
        />
        {/* The legend names each dot, so phones keep only the dot. */}
        <span className="max-sm:sr-only">
          {commitmentStatusLabel(entry.status)}
        </span>
      </span>
    );
  }
  const context = {
    serviceTypeId: plan.serviceTypeId,
    planId: plan.planId,
    personId: person.id,
  };
  return (
    // Above the link that covers the whole row on touch.
    <span className="relative z-10 -my-1 -mr-2 shrink-0 pointer-coarse:mr-0">
      <PlanPersonStatusMenu
        planPersonId={planPersonId}
        currentStatus={
          isConfirmedStatus(entry.status) ? "confirmed" : "scheduled"
        }
        personName={person.name}
        {...context}
        onDecline={() => {
          declineWithUndo(queryClient, { planPersonId, context }, person.name);
        }}
        onError={(message) => {
          toast.error(message);
        }}
      >
        <DropdownMenuItem
          onSelect={() => {
            setReplacing(true);
          }}
        >
          <ArrowLeftRight className="size-3.5" aria-hidden />
          Replace
        </DropdownMenuItem>
      </PlanPersonStatusMenu>
      {replacing ? (
        <ReplaceOnPlanDialog
          person={person}
          planPersonId={planPersonId}
          positionName={entry.positionName}
          serviceTypeId={plan.serviceTypeId}
          planId={plan.planId}
          onClose={() => {
            setReplacing(false);
          }}
        />
      ) : null}
    </span>
  );
};
