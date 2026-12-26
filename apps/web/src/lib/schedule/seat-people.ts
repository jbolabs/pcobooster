import { seatChoices } from "@pcobooster/planning-center-models/second-seats";
import type {
  PersonWithAvailability,
  TeamPosition,
} from "@pcobooster/planning-center-models/types";
import { queryOptions } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";

import { loadScoredCandidates } from "@/hooks/use-position-candidates";
import { queryKeys } from "@/lib/query-keys";

export interface PickerSeat {
  serviceTypeId: string;
  planId: string;
  /** The plan's sort instant as an ISO string. */
  dateKey: string;
  position: TeamPosition;
}

const seatKey = ({ planId, position }: PickerSeat): string =>
  `${planId}:${position.teamId}:${position.id}`;

/** Everyone who could take a seat, best first. */
export const loadSeatPeople = async (
  queryClient: QueryClient,
  seat: PickerSeat
): Promise<readonly PersonWithAvailability[]> => {
  const { serviceTypeId, planId, dateKey, position } = seat;
  const key = seatKey(seat);
  const [people = []] = await loadScoredCandidates(queryClient, [
    {
      serviceTypeId,
      teamId: position.teamId,
      positionId: position.id,
      planId,
      dateKey,
      timePreferenceOptionId: position.timePreferenceOptionId ?? null,
    },
  ]);
  return (
    seatChoices(
      [
        {
          key,
          teamId: position.teamId,
          teamName: position.teamName ?? "",
          positionName: position.name,
          people,
        },
      ],
      planId
    ).get(key) ?? []
  );
};

export const seatPeopleQueryOptions = (
  queryClient: QueryClient,
  seat: PickerSeat
) =>
  queryOptions({
    queryKey: queryKeys.lineupCandidates([seatKey(seat)]),
    queryFn: async () => await loadSeatPeople(queryClient, seat),
    // Its parts are cached and kept current by schedule writes; the combined list is not.
    gcTime: 0,
    staleTime: Number.POSITIVE_INFINITY,
  });
