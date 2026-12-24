import { suggestablePeople } from "@pcobooster/planning-center-models/lineup-suggestions";
import type {
  PersonWithAvailability,
  TeamPosition,
} from "@pcobooster/planning-center-models/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { QueryDataBoundary } from "@/components/query-data-boundary";
import {
  SeatChoices,
  SeatChoicesSkeleton,
} from "@/components/schedule/seat-choices";
import { Item } from "@/components/ui/item";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { loadScoredCandidates } from "@/hooks/use-position-candidates";
import { queryKeys } from "@/lib/query-keys";
import {
  assignPersonMutationOptions,
  formatScheduleClientError,
} from "@/lib/schedule/plan-person-writes";

export interface PickerSeat {
  serviceTypeId: string;
  planId: string;
  /** The plan's sort instant as an ISO string. */
  dateKey: string;
  position: TeamPosition;
}

const PickerChoices = ({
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

/** A row that opens the people who could take a seat, best first; one tap adds them. */
export const SeatPicker = ({
  seat,
  title,
  label,
  note,
  className,
  children,
}: {
  seat: PickerSeat;
  title: string;
  /** What the row does, for screen readers. */
  label: string;
  /** Shown above the people. */
  note?: ReactNode;
  className?: string;
  children: ReactNode;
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
                person,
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
