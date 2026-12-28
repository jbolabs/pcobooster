import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import {
  describeRosterConflict,
  servingElsewhere,
} from "@pcobooster/planning-center-models/roster-conflicts";
import type {
  PlanTime,
  TeamPosition,
} from "@pcobooster/planning-center-models/types";
import type { WeekPerson } from "@pcobooster/planning-center-models/weeks-people";
import { CalendarPlus, Plus } from "@pcobooster/ui/icons";
import { useQueryClient } from "@tanstack/react-query";
import { use, useId, useState } from "react";
import type { ReactNode } from "react";

import { MoreWeeksDialog } from "@/components/schedule/more-weeks-dialog";
import { PositionPickerIcon } from "@/components/schedule/position-picker-icon";
import { ShownWeeksContext } from "@/components/schedule/shown-weeks";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Item } from "@/components/ui/item";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { useSameTimePlans } from "@/hooks/use-same-time-plans";
import type { WeekPlan } from "@/hooks/use-weeks";
import { ReplayMask } from "@/lib/replay-mask";
import { addWithUndo } from "@/lib/schedule/add-with-undo";

/**
 * The positions, then where they already serve at the same time. That mounts with the open menu,
 * so only a week someone asks about reads the other service types, and sits last so nothing moves.
 */
const OpeningsGroup = ({
  week,
  personId,
  times,
  children,
}: {
  week: WeekPlan;
  personId: string;
  times: readonly PlanTime[] | undefined;
  children: ReactNode;
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  const { data: otherPlans } = useSameTimePlans({
    planId: week.plan.id,
    planDate: new Date(week.dateKey),
    times,
    enabled: true,
  });
  const lines =
    otherPlans === undefined || times === undefined
      ? []
      : describeRosterConflict(
          {
            away: null,
            sameTime: servingElsewhere(personId, times, otherPlans),
          },
          orgTimeZone
        );
  return (
    <DropdownMenuGroup>
      {children}
      {lines.length === 0 ? null : (
        <DropdownMenuLabel>
          {lines.map((line) => (
            <span
              key={line}
              className="text-status-scheduled block text-balance"
            >
              {line}
            </span>
          ))}
        </DropdownMenuLabel>
      )}
    </DropdownMenuGroup>
  );
};

/**
 * A week someone is free, with a position of theirs still open: lists those positions and puts
 * them on the chosen one. The mark shows on hover, and always where there is no pointer.
 */
export const WeeksSchedulePerson = ({
  serviceTypeId,
  week,
  person,
  openings,
  times,
}: {
  serviceTypeId: string;
  week: WeekPlan;
  person: WeekPerson;
  openings: readonly TeamPosition[];
  /** The plan's times; undefined until they load. */
  times: readonly PlanTime[] | undefined;
}) => {
  const labelId = useId();
  const [choosingWeeks, setChoosingWeeks] = useState(false);
  const weeks = use(ShownWeeksContext);
  const [first, ...others] = openings;
  const canChooseWeeks = first !== undefined && weeks.length > 1;
  const queryClient = useQueryClient();
  const orgTimeZone = useOrganizationTimeZone();
  const date = formatCalendarDateLabel(
    new Date(week.dateKey),
    orgTimeZone,
    "weekdayMonthDay"
  );
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Item
              size="row"
              className="group/schedule"
              render={<button type="button" aria-labelledby={labelId} />}
            />
          }
        >
          <span id={labelId} className="sr-only">
            Schedule <ReplayMask>{person.name}</ReplayMask>, {date}
          </span>
          <Plus
            aria-hidden
            className="text-muted-foreground can-hover:opacity-0 can-hover:group-hover/schedule:opacity-100 can-hover:group-focus-visible/schedule:opacity-100 can-hover:group-aria-expanded/schedule:opacity-100 size-4"
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <OpeningsGroup week={week} personId={person.id} times={times}>
            {openings.map((position) => (
              <DropdownMenuItem
                key={position.id}
                onClick={() => {
                  void addWithUndo(
                    queryClient,
                    {
                      slot: {
                        serviceTypeId,
                        planId: week.plan.id,
                        teamId: position.teamId,
                        teamName: position.teamName,
                        positionId: position.id,
                        positionName: position.name,
                      },
                      person: {
                        id: person.id,
                        fullName: person.name,
                        photoThumbnailUrl: person.photoThumbnailUrl,
                      },
                    },
                    false
                  );
                }}
              >
                <PositionPickerIcon
                  teamName={position.teamName ?? ""}
                  positionName={position.name}
                />
                {position.name}
              </DropdownMenuItem>
            ))}
          </OpeningsGroup>
          {canChooseWeeks ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => {
                  setChoosingWeeks(true);
                }}
              >
                <CalendarPlus className="size-3.5" aria-hidden />
                Choose weeks
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {canChooseWeeks ? (
        <MoreWeeksDialog
          open={choosingWeeks}
          onOpenChange={setChoosingWeeks}
          serviceTypeId={serviceTypeId}
          positions={[first, ...others]}
          person={{
            personId: person.id,
            name: person.name,
            photoThumbnailUrl: person.photoThumbnailUrl,
          }}
          weeks={weeks}
          startOn={week.plan.id}
        />
      ) : null}
    </>
  );
};
