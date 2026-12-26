import { mayLeadSongs } from "@pcobooster/planning-center-models/plan-leaders";
import type { SlotRef } from "@pcobooster/planning-center-models/scheduling-notifications";
import { seatChoices } from "@pcobooster/planning-center-models/second-seats";
import type {
  PersonWithAvailability,
  TeamPosition,
} from "@pcobooster/planning-center-models/types";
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
import { loadScoredCandidates } from "@/hooks/use-position-candidates";
import { useSongsDone } from "@/hooks/use-songs-done";
import { queryKeys } from "@/lib/query-keys";
import { planSlotLink } from "@/lib/schedule-navigation";
import { addWithUndo } from "@/lib/schedule/add-with-undo";
import { cn } from "@/lib/utils";

export interface PickerSeat {
  serviceTypeId: string;
  planId: string;
  /** The plan's sort instant as an ISO string. */
  dateKey: string;
  position: TeamPosition;
}

/** Everyone who could take a seat, best first. */
export const PickerChoices = ({
  seat: { serviceTypeId, planId, dateKey, position },
  onChoose,
}: {
  seat: PickerSeat;
  onChoose: (person: PersonWithAvailability) => void;
}) => {
  const queryClient = useQueryClient();
  const key = `${planId}:${position.teamId}:${position.id}`;
  const query = useQuery({
    queryKey: queryKeys.lineupCandidates([key]),
    queryFn: async () =>
      await loadScoredCandidates(queryClient, [
        {
          serviceTypeId,
          teamId: position.teamId,
          positionId: position.id,
          planId,
          dateKey,
          timePreferenceOptionId: position.timePreferenceOptionId ?? null,
        },
      ]),
    // Its parts are cached and kept current by schedule writes; the combined list is not.
    gcTime: 0,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const choices =
    seatChoices(
      [
        {
          key,
          teamId: position.teamId,
          teamName: position.teamName ?? "",
          positionName: position.name,
          people: query.data?.[0] ?? [],
        },
      ],
      planId
    ).get(key) ?? [];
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
  size?: ComponentProps<typeof Item>["size"];
  className?: string;
  triggerProps?: ReturnType<GetIntentPrefetchProps<SlotRef>>;
  children: ReactNode;
}) => {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const searchLeaders = useLeaderSearch();
  const { serviceTypeId, planId, position } = seat;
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
        </div>
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};
