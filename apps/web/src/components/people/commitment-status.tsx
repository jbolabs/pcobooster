import type { PeopleDashboardMonthDay } from "@pcobooster/contracts/http/people-schemas";
import { serviceTypeAbilities } from "@pcobooster/planning-center-models/access";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  commitmentDot,
  commitmentDotClassName,
  commitmentStatusLabel,
  isConfirmedStatus,
} from "@/components/people/calendar";
import { PlanPersonStatusMenu } from "@/components/schedule/plan-person-status-menu";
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
      <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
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
    // Above the link that covers the whole row on touch, and centered on its first line there.
    <span className="relative z-10 -mr-3 max-sm:-my-4">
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
      />
    </span>
  );
};
