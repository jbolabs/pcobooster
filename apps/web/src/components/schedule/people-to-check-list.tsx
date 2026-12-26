import { getInitials } from "@pcobooster/planning-center-models/initials";
import {
  askedLabel,
  assignmentsOfPeople,
  countPeople,
  unansweredAssignments,
} from "@pcobooster/planning-center-models/people-to-check";
import type { Assignment } from "@pcobooster/planning-center-models/people-to-check";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { Link, linkOptions, useSearch } from "@tanstack/react-router";
import type { ComponentProps, ReactNode } from "react";

import { InlineRetry } from "@/components/inline-retry";
import { PageScrollArea } from "@/components/page-shell";
import { RosterConflictLine } from "@/components/schedule/roster-conflict-line";
import { WeeksPersonMenu } from "@/components/schedule/weeks-person-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { buttonVariants } from "@/components/ui/button-variants";
import { Panel, PanelBody, PanelHeading } from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import type { RosterConflicts } from "@/hooks/use-roster-conflicts";
import { ReplayMask } from "@/lib/replay-mask";
import { peopleToCheckOf } from "@/lib/route-search";
import type { PeopleToCheck } from "@/lib/route-search";

const NO_GROUPS: readonly TeamPositionGroup[] = [];

interface PlanRef {
  serviceTypeId: string;
  planId: string;
  /** The plan's sort instant as an ISO string; null when it has none. */
  dateKey: string | null;
}

const AssignmentRow = ({
  plan,
  assignment,
  conflicts,
}: {
  plan: PlanRef;
  assignment: Assignment;
  conflicts: RosterConflicts["byPersonId"];
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  const { person, position } = assignment;
  const asked =
    person.status === "pending" ? askedLabel(assignment, orgTimeZone) : null;
  return (
    <li className="flex min-h-14 items-center gap-3 py-1.5 pr-1.5 pl-3.5">
      <Avatar className="max-[19rem]:hidden">
        <AvatarImage src={person.photoThumbnailUrl ?? undefined} alt="" />
        <AvatarFallback>{getInitials(person.name)}</AvatarFallback>
      </Avatar>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-medium min-[19rem]:truncate">
          <ReplayMask>{person.name}</ReplayMask>
        </span>
        <span className="text-muted-foreground text-xs">
          {position.name}
          {asked === null ? null : ` · ${asked}`}
        </span>
        <RosterConflictLine
          conflict={conflicts.get(person.personId ?? "")}
          wraps
        />
      </span>
      <WeeksPersonMenu {...plan} position={position} person={person} />
    </li>
  );
};

const titleOf = (
  show: PeopleToCheck,
  count: number,
  status: RosterConflicts["status"]
): string => {
  const people = count === 1 ? "1 person" : `${count} people`;
  if (show === "conflicts") {
    if (count > 0) {
      return `${people} may not make it`;
    }
    return status === "failed"
      ? "People who may not make it"
      : "Everyone can make it";
  }
  if (count === 0) {
    return "Everyone has responded";
  }
  return `${people} ${count === 1 ? "hasn’t" : "haven’t"} responded`;
};

/** Lineup with only the people to chase, each with their status to change in place. */
const PeopleToCheckList = ({
  plan,
  show,
  groups = NO_GROUPS,
  isLoading,
  conflicts,
}: {
  plan: PlanRef;
  show: PeopleToCheck;
  groups: readonly TeamPositionGroup[] | undefined;
  isLoading: boolean;
  conflicts: RosterConflicts;
}) => {
  const assignments =
    show === "unanswered"
      ? unansweredAssignments(groups)
      : assignmentsOfPeople(groups, conflicts.byPersonId);
  const isChecking =
    isLoading ||
    (show === "conflicts" &&
      assignments.length === 0 &&
      conflicts.status === "checking");
  return (
    <PageScrollArea>
      <Panel className="w-full max-w-2xl">
        <PanelHeading
          title={
            isChecking ? (
              <Skeleton variant="text" className="h-3.5 w-40" />
            ) : (
              titleOf(show, countPeople(assignments), conflicts.status)
            )
          }
          action={
            <Link
              {...linkOptions({
                to: "/services/$serviceTypeId/plans/$planId/$view",
                params: {
                  serviceTypeId: plan.serviceTypeId,
                  planId: plan.planId,
                  view: "lineup",
                },
              })}
              replace
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              Show everyone
            </Link>
          }
        />
        {assignments.length === 0 ? null : (
          <PanelBody render={<ul />}>
            {assignments.map((assignment) => (
              <AssignmentRow
                key={assignment.person.planPersonId}
                plan={plan}
                assignment={assignment}
                conflicts={conflicts.byPersonId}
              />
            ))}
          </PanelBody>
        )}
        {show === "conflicts" && conflicts.failure !== null ? (
          <PanelBody>
            <div className="px-3.5 py-3">
              <InlineRetry
                label={
                  assignments.length === 0
                    ? "Couldn’t check who can make it"
                    : "Couldn’t check everyone"
                }
                failure={conflicts.failure}
              />
            </div>
          </PanelBody>
        ) : null}
      </Panel>
    </PageScrollArea>
  );
};

/** Everyone in the lineup, or only the people the address asks for. */
export const LineupPeople = ({
  children,
  ...list
}: Omit<ComponentProps<typeof PeopleToCheckList>, "show"> & {
  children: ReactNode;
}): ReactNode => {
  const { show } = useSearch({
    from: "/_app/services/$serviceTypeId/plans/$planId/$view",
  });
  const people = peopleToCheckOf(show);
  return people === null ? (
    children
  ) : (
    <PeopleToCheckList {...list} show={people} />
  );
};
