import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type { EarlierPerson } from "@pcobooster/planning-center-models/lineup-suggestions";
import type {
  DeclinedPositionPerson,
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

/** Open slots Planning Center still needs someone for on this position. */
export const openSlotCount = (position: TeamPosition): number =>
  position.neededCount ?? 0;

const openSlotsOn = (
  groups: readonly TeamPositionGroup[],
  { teamId, positionId }: Pick<OpenRosterSeat, "teamId" | "positionId">
): number => {
  const position = groups
    .find((group) => group.teamId === teamId)
    ?.positions.find(({ id }) => id === positionId);
  return position === undefined ? 0 : openSlotCount(position);
};

/** The positions among `seats` with fewer open slots than before, each named once. */
export const positionsWithFewerOpen = (
  before: readonly TeamPositionGroup[],
  after: readonly TeamPositionGroup[],
  seats: readonly Pick<
    OpenRosterSeat,
    "teamId" | "positionId" | "positionName"
  >[]
): string[] => [
  ...new Set(
    seats.flatMap((seat) =>
      openSlotsOn(after, seat) < openSlotsOn(before, seat)
        ? [seat.positionName]
        : []
    )
  ),
];

/** Open slots left to show once each decline still to cover shows its own. */
export const openBeyondDeclines = (position: TeamPosition): number =>
  Math.max(0, openSlotCount(position) - (position.declinedPeople?.length ?? 0));

/** Someone back on a position they declined covers their own decline; anyone else, the oldest. */
export const coverOldestDecline = (
  declines: readonly DeclinedPositionPerson[],
  coverId: string
): DeclinedPositionPerson[] =>
  declines.some(({ personId }) => personId === coverId)
    ? declines.filter(({ personId }) => personId !== coverId)
    : declines.slice(1);

/** One open slot on a position that has a roster to suggest people from. */
export interface OpenRosterSeat {
  /** Unique across plans. */
  key: string;
  planId: string;
  teamId: string;
  teamName: string;
  positionId: string;
  positionName: string;
  timePreferenceOptionId: string | null;
}

export const usesRoster = ({ source }: TeamPosition): boolean =>
  source === undefined || source === "team_position";

const toSeat = (
  planId: string,
  { teamId, teamName }: TeamPositionGroup,
  position: TeamPosition,
  index: number
): OpenRosterSeat => ({
  key: `${planId}:${teamId}:${position.id}:${index}`,
  planId,
  teamId,
  teamName,
  positionId: position.id,
  positionName: position.name,
  timePreferenceOptionId: position.timePreferenceOptionId ?? null,
});

/** Every open slot in list order, once per person still needed. */
export const openRosterSeats = (
  planId: string,
  groups: readonly TeamPositionGroup[]
): OpenRosterSeat[] =>
  groups.flatMap((group) =>
    group.positions.flatMap((position) =>
      usesRoster(position)
        ? Array.from({ length: openSlotCount(position) }, (_, index) =>
            toSeat(planId, group, position, index)
          )
        : []
    )
  );

/** A seat on `planId` for each person on another plan's team, declined people left out, and who had it. */
export const filledRosterSeats = (
  planId: string,
  groups: readonly TeamPositionGroup[]
): { seat: OpenRosterSeat; person: EarlierPerson | null }[] =>
  groups.flatMap((group) =>
    group.positions.flatMap((position) =>
      usesRoster(position)
        ? (position.filledPeople ?? []).map(({ personId, name }, index) => ({
            seat: toSeat(planId, group, position, index),
            person: isNonEmptyString(personId) ? { id: personId, name } : null,
          }))
        : []
    )
  );
