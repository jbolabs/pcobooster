import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { mayLeadSongs } from "@pcobooster/planning-center-models/plan-leaders";
import type { SlotRef } from "@pcobooster/planning-center-models/scheduling-notifications";
import type { PersonWithAvailability } from "@pcobooster/planning-center-models/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import type { ComponentProps, ReactNode } from "react";

import { QueryDataBoundary } from "@/components/query-data-boundary";
import { useLeaderSearch } from "@/components/schedule/leader-search-context";
import {
  SeatChoices,
  SeatChoicesSkeleton,
} from "@/components/schedule/seat-choices";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { Item } from "@/components/ui/item";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import type { GetIntentPrefetchProps } from "@/hooks/use-intent-prefetch";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { useSongsDone } from "@/hooks/use-songs-done";
import { planSlotLink } from "@/lib/schedule-navigation";
import { addWithUndo } from "@/lib/schedule/add-with-undo";
import {
  closeSpotsWithUndo,
  noOneNeededLabel,
  spotsToClose,
} from "@/lib/schedule/close-spots-with-undo";
import { seatPeopleQueryOptions } from "@/lib/schedule/seat-people";
import type { PickerSeat } from "@/lib/schedule/seat-people";
import { cn } from "@/lib/utils";

/** Everyone who could take a seat, best first. */
export const PickerChoices = ({
  seat,
  onChoose,
}: {
  seat: PickerSeat;
  onChoose: (person: PersonWithAvailability) => void;
}) => {
  const { serviceTypeId, planId, dateKey, position } = seat;
  const queryClient = useQueryClient();
  const query = useQuery(seatPeopleQueryOptions(queryClient, seat));
  const choices = query.data ?? [];
  const songsDone = useSongsDone(
    {
      serviceTypeId,
      planId,
      planDate: new Date(dateKey),
      teamName: position.teamName ?? "",
      positionName: position.name,
    },
    choices.map(({ id }) => id)
  );
  return (
    <QueryDataBoundary query={query} title="Couldn’t load who is free">
      {query.data === undefined ? (
        <SeatChoicesSkeleton />
      ) : (
        <SeatChoices
          chosenId={null}
          choices={choices}
          dateKey={dateKey}
          songsDone={songsDone}
          onChoose={(personId) => {
            const person = choices.find(({ id }) => id === personId);
            if (person !== undefined) {
              onChoose(person);
            }
          }}
        />
      )}
    </QueryDataBoundary>
  );
};

/** A row that opens the people who could take a seat, best first; one tap adds them. */
export const SeatPicker = ({
  seat,
  title,
  label,
  note,
  announce = false,
  canClose = false,
  size = "row",
  className,
  triggerProps,
  children,
}: {
  seat: PickerSeat;
  title: string;
  /** What the row does, for screen readers. */
  label: string;
  /** Shown above the people. */
  note?: ReactNode;
  /** Name who was added in a toast with Undo, where the page doesn't list them. */
  announce?: boolean;
  /** Offer to need no one, where the row is the position's open spots. */
  canClose?: boolean;
  size?: ComponentProps<typeof Item>["size"];
  className?: string;
  triggerProps?: ReturnType<GetIntentPrefetchProps<SlotRef>>;
  children: ReactNode;
}) => {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const searchLeaders = useLeaderSearch();
  const orgTimeZone = useOrganizationTimeZone();
  const { serviceTypeId, planId, dateKey, position } = seat;
  const closing = canClose ? spotsToClose(position) : 0;
  return (
    <ResponsivePopover open={open} onOpenChange={setOpen}>
      <ResponsivePopoverTrigger
        render={
          <Item
            size={size}
            className={className}
            {...triggerProps}
            render={<button type="button" aria-label={label} />}
          />
        }
      >
        {children}
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent
        title={title}
        showTitle
        align="start"
        className="w-80"
      >
        {note}
        <PickerChoices
          seat={seat}
          onChoose={(person) => {
            setOpen(false);
            void addWithUndo(
              queryClient,
              {
                slot: {
                  serviceTypeId,
                  planId,
                  teamId: position.teamId,
                  teamName: position.teamName ?? "",
                  positionId: position.id,
                  positionName: position.name,
                },
                person,
              },
              announce
            );
          }}
        />
        <div className="border-border/60 flex flex-col border-t p-1 pointer-coarse:gap-1">
          {mayLeadSongs(position.name, position.teamName ?? "") ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full justify-between"
              onClick={() => {
                setOpen(false);
                searchLeaders(seat);
              }}
            >
              Compare songs and keys
              <ChevronRight aria-hidden data-icon="inline-end" />
            </Button>
          ) : null}
          <Link
            {...planSlotLink({
              serviceTypeId,
              planId,
              view: "assign",
              teamId: position.teamId,
              positionId: position.id,
            })}
            className={cn(
              buttonVariants({ variant: "ghost", size: "sm" }),
              "w-full justify-between"
            )}
          >
            See everyone
            <ChevronRight aria-hidden data-icon="inline-end" />
          </Link>
          {closing === 0 ? null : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full justify-start"
              onClick={() => {
                setOpen(false);
                closeSpotsWithUndo(
                  queryClient,
                  { serviceTypeId, planId, position, count: closing },
                  formatCalendarDateLabel(
                    new Date(dateKey),
                    orgTimeZone,
                    "monthDay"
                  )
                );
              }}
            >
              {noOneNeededLabel(position)}
            </Button>
          )}
        </div>
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};
