import type { PeopleDashboardPerson } from "@pcobooster/contracts/http/people-schemas";
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { describeNewVolunteer } from "@pcobooster/planning-center-models/new-volunteers";
import type { NewVolunteer } from "@pcobooster/planning-center-models/new-volunteers";
import { Link } from "@tanstack/react-router";
import { Sprout } from "lucide-react";

import { ListCard, PersonList } from "@/components/people/team-attention";
import type { PersonListCallbacks } from "@/components/people/team-attention";
import { buttonVariants } from "@/components/ui/button-variants";
import { useNextOpenPlan } from "@/hooks/use-new-volunteers";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { formatDayKey, formatWeekdayDayKey } from "@/lib/team-health";

/** Opens Assign at their position on the next date they can serve; nothing until one is known. */
const ScheduleLink = ({
  volunteer: { member, position },
  serviceTypeId,
}: {
  volunteer: NewVolunteer<PeopleDashboardPerson>;
  serviceTypeId: string;
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  const plan = useNextOpenPlan(member.id, serviceTypeId);
  return plan === null ? null : (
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

/** New people who have barely served, each with the next date they could. */
export const NewVolunteerList = ({
  entries,
  ...callbacks
}: PersonListCallbacks & {
  entries: readonly NewVolunteer<PeopleDashboardPerson>[];
}) => (
  <ListCard
    icon={<Sprout className="size-4" />}
    title="New to the team"
    description="Joined in the last 90 days and served twice at most."
    count={entries.length}
  >
    <PersonList
      entries={entries}
      progress="complete"
      empty=""
      personOf={({ member }) => member}
      renderDetail={(volunteer) =>
        `${describeNewVolunteer(volunteer)} · Joined ${formatDayKey(volunteer.joinedOn)}`
      }
      renderAction={(volunteer) => {
        const {
          nextServingOn,
          position: { serviceTypeId },
        } = volunteer;
        if (nextServingOn !== null) {
          return (
            <span className="text-muted-foreground pr-1.5 text-xs tabular-nums">
              {formatWeekdayDayKey(nextServingOn)}
            </span>
          );
        }
        return serviceTypeId === null ? null : (
          <ScheduleLink volunteer={volunteer} serviceTypeId={serviceTypeId} />
        );
      }}
      {...callbacks}
    />
  </ListCard>
);
