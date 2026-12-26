import type { PeopleDashboardPerson } from "@pcobooster/contracts/http/people-schemas";
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import type { NewVolunteer } from "@pcobooster/planning-center-models/new-volunteers";
import { Link } from "@tanstack/react-router";

import { buttonVariants } from "@/components/ui/button-variants";
import { useNextOpenPlan } from "@/hooks/use-new-volunteers";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";

/** Opens Assign at their position on the next date they can serve; nothing until one is known. */
export const ScheduleNewVolunteer = ({
  volunteer: { member, position },
  serviceTypeId,
}: {
  volunteer: NewVolunteer<PeopleDashboardPerson>;
  serviceTypeId: string;
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  const plan = useNextOpenPlan(member, serviceTypeId);
  return plan === null || plan === undefined ? null : (
    <Link
      to="/services/$serviceTypeId/plans/$planId/$view"
      params={{ serviceTypeId, planId: plan.id, view: "assign" }}
      search={{ teamId: position.teamId, positionId: position.id }}
      className={buttonVariants({ variant: "outline", size: "xs" })}
    >
      Schedule {formatCalendarDateLabel(plan.sortDate, orgTimeZone, "monthDay")}
    </Link>
  );
};
