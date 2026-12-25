import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import type { TeamPosition } from "@pcobooster/planning-center-models/types";
import type { WeekPerson } from "@pcobooster/planning-center-models/weeks-people";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useId } from "react";

import { PositionPickerIcon } from "@/components/schedule/position-picker-icon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Item } from "@/components/ui/item";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import type { WeekPlan } from "@/hooks/use-weeks";
import { ReplayMask } from "@/lib/replay-mask";
import { addWithUndo } from "@/lib/schedule/add-with-undo";

/**
 * A week someone is free, with a position of theirs still open: lists those positions and puts
 * them on the chosen one. The mark shows on hover, and always where there is no pointer.
 */
export const WeeksSchedulePerson = ({
  serviceTypeId,
  week,
  person,
  openings,
}: {
  serviceTypeId: string;
  week: WeekPlan;
  person: WeekPerson;
  openings: readonly TeamPosition[];
}) => {
  const labelId = useId();
  const queryClient = useQueryClient();
  const orgTimeZone = useOrganizationTimeZone();
  const date = formatCalendarDateLabel(
    new Date(week.dateKey),
    orgTimeZone,
    "weekdayMonthDay"
  );
  return (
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
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
