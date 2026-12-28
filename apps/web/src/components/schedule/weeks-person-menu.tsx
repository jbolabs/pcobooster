import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import { usesRoster } from "@pcobooster/planning-center-models/open-seats";
import type {
  FilledPositionPerson,
  TeamPosition,
} from "@pcobooster/planning-center-models/types";
import {
  ArrowLeftRight,
  CalendarPlus,
  CalendarSearch,
  UserPlus,
} from "@pcobooster/ui/icons";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { use, useState } from "react";
import type { ComponentProps } from "react";
import { toast } from "sonner";

import { AddPersonDialog } from "@/components/schedule/add-person-dialog";
import { MoreWeeksDialog } from "@/components/schedule/more-weeks-dialog";
import { MovePositionItems } from "@/components/schedule/move-position-items";
import { getPlanPersonStatusValue } from "@/components/schedule/plan-person-status";
import { PlanPersonStatusMenu } from "@/components/schedule/plan-person-status-menu";
import { ReplacePersonDialog } from "@/components/schedule/replace-person-dialog";
import { ShownWeeksContext } from "@/components/schedule/shown-weeks";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { planSlotLink } from "@/lib/schedule-navigation";
import { moveOnPlan } from "@/lib/schedule/move-on-plan";
import { canReplaceOn } from "@/lib/schedule/upcoming";

/** What to do about someone scheduled, and about the position they are on. */
export const WeeksPersonMenu = ({
  serviceTypeId,
  planId,
  dateKey,
  position,
  person,
  trigger,
}: {
  serviceTypeId: string;
  planId: string;
  /** The plan's sort instant as an ISO string; null when it has none. */
  dateKey: string | null;
  position: TeamPosition;
  person: FilledPositionPerson;
  /** What opens the menu; the status itself when absent. */
  trigger?: ComponentProps<typeof PlanPersonStatusMenu>["trigger"];
}) => {
  const queryClient = useQueryClient();
  const [replacing, setReplacing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addingWeeks, setAddingWeeks] = useState(false);
  const weeks = use(ShownWeeksContext);
  const { personId } = person;
  const canAddWeeks =
    weeks.length > 1 && usesRoster(position) && isNonEmptyString(personId);
  const team = weeks
    .find(({ plan }) => plan.id === planId)
    ?.groups?.find(({ teamId }) => teamId === position.teamId);
  const seat =
    dateKey === null ? null : { serviceTypeId, planId, dateKey, position };
  const replaceable = seat !== null && canReplaceOn(seat);
  return (
    <>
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
        more={
          <>
            {replaceable && team !== undefined && isNonEmptyString(personId) ? (
              <MovePositionItems
                serviceTypeId={serviceTypeId}
                group={team}
                personId={personId}
                positionId={position.id}
                onMove={(to) => {
                  void moveOnPlan(
                    queryClient,
                    {
                      serviceTypeId,
                      planId,
                      from: position,
                      person: { ...person, personId },
                    },
                    to
                  );
                }}
              />
            ) : null}
            {replaceable && team !== undefined ? (
              <DropdownMenuItem
                onSelect={() => {
                  setAdding(true);
                }}
              >
                <UserPlus className="size-3.5" aria-hidden />
                Add another
              </DropdownMenuItem>
            ) : null}
            {canAddWeeks ? (
              <DropdownMenuItem
                onSelect={() => {
                  setAddingWeeks(true);
                }}
              >
                <CalendarPlus className="size-3.5" aria-hidden />
                Choose weeks
              </DropdownMenuItem>
            ) : null}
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
          </>
        }
      >
        {replaceable ? (
          <DropdownMenuItem
            onSelect={() => {
              setReplacing(true);
            }}
          >
            <ArrowLeftRight className="size-3.5" aria-hidden />
            Replace
          </DropdownMenuItem>
        ) : null}
      </PlanPersonStatusMenu>
      {replaceable ? (
        <ReplacePersonDialog
          open={replacing}
          onOpenChange={setReplacing}
          person={person}
          seat={seat}
        />
      ) : null}
      {replaceable ? (
        <AddPersonDialog open={adding} onOpenChange={setAdding} seat={seat} />
      ) : null}
      {canAddWeeks ? (
        <MoreWeeksDialog
          open={addingWeeks}
          onOpenChange={setAddingWeeks}
          serviceTypeId={serviceTypeId}
          positions={[position]}
          person={{ ...person, personId }}
          weeks={weeks}
        />
      ) : null}
    </>
  );
};
