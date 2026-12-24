import { getInitials } from "@pcobooster/planning-center-models/initials";
import { suggestablePeople } from "@pcobooster/planning-center-models/lineup-suggestions";
import type {
  DeclinedPositionPerson,
  PersonWithAvailability,
  TeamPosition,
} from "@pcobooster/planning-center-models/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { QueryDataBoundary } from "@/components/query-data-boundary";
import { AvatarStatus } from "@/components/schedule/avatar-status";
import {
  SeatChoices,
  SeatChoicesSkeleton,
} from "@/components/schedule/seat-choices";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Item } from "@/components/ui/item";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { loadScoredCandidates } from "@/hooks/use-position-candidates";
import { queryKeys } from "@/lib/query-keys";
import { ReplayMask } from "@/lib/replay-mask";
import {
  assignPersonMutationOptions,
  formatScheduleClientError,
} from "@/lib/schedule/plan-person-writes";

type RowSize = "default" | "sm";

/** Someone who said no: still named, crossed out, with room for someone else. */
export const DeclinedPersonContent = ({
  person,
  size = "default",
}: {
  person: DeclinedPositionPerson;
  size?: RowSize;
}) => (
  <>
    <AvatarStatus status="declined" size={size}>
      <Avatar size={size}>
        <AvatarImage src={person.photoThumbnailUrl ?? undefined} alt="" />
        <AvatarFallback>{getInitials(person.name)}</AvatarFallback>
      </Avatar>
    </AvatarStatus>
    <span className="text-muted-foreground min-w-0 flex-1 truncate text-sm line-through">
      <ReplayMask>{person.name}</ReplayMask>
    </span>
    <UserPlus aria-hidden className="text-status-declined size-4 shrink-0" />
  </>
);

export interface DeclinedSeat {
  serviceTypeId: string;
  planId: string;
  /** The plan's sort instant as an ISO string. */
  dateKey: string;
  position: TeamPosition;
}

const ReplacementChoices = ({
  seat: { serviceTypeId, planId, dateKey, position },
  onChoose,
}: {
  seat: DeclinedSeat;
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
    suggestablePeople([{ key, people: query.data?.[0] ?? [] }], planId).get(
      key
    ) ?? [];
  return (
    <QueryDataBoundary query={query} title="Couldn't load who is free">
      {query.data === undefined ? (
        <SeatChoicesSkeleton />
      ) : (
        <SeatChoices
          chosenId={null}
          choices={choices}
          dateKey={dateKey}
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

/** A declined person's row. It opens the people who could cover, best first; one tap adds them. */
export const ReplaceDeclined = ({
  person,
  seat,
  size,
  className,
}: {
  person: DeclinedPositionPerson;
  seat: DeclinedSeat;
  size?: RowSize;
  className?: string;
}) => {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const { mutate: assign } = useMutation(
    assignPersonMutationOptions(queryClient)
  );
  const { serviceTypeId, planId, position } = seat;
  return (
    <ResponsivePopover open={open} onOpenChange={setOpen}>
      <ResponsivePopoverTrigger
        render={
          <Item
            size="row"
            className={className}
            render={
              <button
                type="button"
                aria-label={`${position.name}, declined. Choose a replacement`}
              />
            }
          />
        }
      >
        <DeclinedPersonContent person={person} size={size} />
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent
        title={`Replace on ${position.name}`}
        showTitle
        align="start"
        className="w-80"
      >
        {person.reason === null ? null : (
          <p className="text-muted-foreground px-3 pb-2 text-sm md:pt-3">
            <ReplayMask>{person.reason}</ReplayMask>
          </p>
        )}
        <ReplacementChoices
          seat={seat}
          onChoose={(replacement) => {
            setOpen(false);
            assign(
              {
                slot: {
                  serviceTypeId,
                  planId,
                  teamId: position.teamId,
                  teamName: position.teamName,
                  positionId: position.id,
                  positionName: position.name,
                },
                person: replacement,
              },
              {
                onError: (error) => {
                  toast.error(formatScheduleClientError(error));
                },
              }
            );
          }}
        />
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};
