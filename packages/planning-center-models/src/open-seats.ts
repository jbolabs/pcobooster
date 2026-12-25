import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import type { EarlierPerson } from "@pcobooster/planning-center-models/lineup-suggestions";
import type {
  DeclinedPositionPerson,
  FilledPositionPerson,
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

/** One of an earlier team's seats to fill again, and who had it. */
export interface EarlierTeamSeat {
  readonly seat: OpenRosterSeat;
  readonly person: EarlierPerson | null;
}

/** The people on a position, once each: a split team lists someone once per service. */
const peopleOn = (position: TeamPosition): FilledPositionPerson[] => {
  const seen = new Set<string>();
  return (position.filledPeople ?? []).filter(({ personId }) => {
    if (!isNonEmptyString(personId)) {
      return true;
    }
    const isFirst = !seen.has(personId);
    seen.add(personId);
    return isFirst;
  });
};

const positionKey = ({ teamId }: TeamPositionGroup, { id }: TeamPosition) =>
  `${teamId}:${id}`;

/** The positions each person is on, by `positionKey`, with their names. */
const positionsByPerson = (
  groups: readonly TeamPositionGroup[]
): Map<string, Map<string, string>> => {
  const byPerson = new Map<string, Map<string, string>>();
  for (const group of groups) {
    for (const position of group.positions) {
      for (const { personId } of position.filledPeople ?? []) {
        if (isNonEmptyString(personId)) {
          const positions = byPerson.get(personId) ?? new Map<string, string>();
          positions.set(positionKey(group, position), position.name);
          byPerson.set(personId, positions);
        }
      }
    }
  }
  return byPerson;
};

/**
 * What is left of an earlier plan's team to bring to `planId`: a seat for each person it had,
 * less the ones people on the plan already fill. Declined people don't count on either plan.
 */
export const earlierTeamSeats = (
  planId: string,
  earlier: readonly TeamPositionGroup[],
  current: readonly TeamPositionGroup[]
): EarlierTeamSeat[] => {
  const onPlan = new Map(
    current.flatMap((group) =>
      group.positions.map(
        (position) =>
          [positionKey(group, position), peopleOn(position)] as const
      )
    )
  );
  const heldThen = positionsByPerson(earlier);
  const heldNow = positionsByPerson(current);

  const toPerson = (id: string, name: string): EarlierPerson => {
    const then = heldThen.get(id);
    const now = [...(heldNow.get(id) ?? [])];
    // Someone now on a position they didn't have then may not manage both.
    const alsoOn = now.every(([key]) => then?.has(key) === true)
      ? now.map(([, positionName]) => positionName)
      : [];
    return { id, name, ...(alsoOn.length > 0 ? { alsoOn } : undefined) };
  };

  return earlier.flatMap((group) =>
    group.positions.flatMap((position) => {
      if (!usesRoster(position)) {
        return [];
      }
      const then = peopleOn(position);
      const now = onPlan.get(positionKey(group, position)) ?? [];
      const nowIds = new Set(now.map(({ personId }) => personId));
      return then
        .filter(
          ({ personId }) => !isNonEmptyString(personId) || !nowIds.has(personId)
        )
        .slice(0, Math.max(0, then.length - now.length))
        .map(({ personId, name }, index) => ({
          seat: toSeat(planId, group, position, index),
          person: isNonEmptyString(personId) ? toPerson(personId, name) : null,
        }));
    })
  );
};
