/**
 * Which open positions are worth asking about. Many churches make plans months ahead from one
 * list with far more positions than they ever fill, so a spot counts as open only up to what
 * recent plans filled. The rest is "usually left open": still there to fill, just not counted.
 */
import type {
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

/** Fewer say nothing about what is usual. */
const FEWEST_PLANS = 3;

/** The most a position had on one recent plan. */
export interface UsualPosition {
  /** Matches the same position on any plan. */
  readonly key: string;
  /** People on it. */
  readonly filled: number;
  /** People on it and spots still open, together. */
  readonly asked: number;
}

/** Ids can differ between plans, so positions match by team and name. */
const usualKey = (
  { teamId }: Pick<TeamPositionGroup, "teamId">,
  { name }: TeamPosition
): string => `${teamId}:${name.trim().toLowerCase()}`;

const filledCount = ({
  filledConfirmedCount = 0,
  filledPendingCount = 0,
}: TeamPosition): number => filledConfirmedCount + filledPendingCount;

const neededOf = ({ neededCount = 0 }: TeamPosition): number =>
  Math.max(0, neededCount);

/**
 * What recent plans had on each position. Null when too few of them had anyone on them, such as
 * at a church that has only just started scheduling here.
 */
export const usualStaffing = (
  recentPlans: readonly (readonly TeamPositionGroup[])[]
): UsualPosition[] | null => {
  const staffed = recentPlans.filter((groups) =>
    groups.some(({ positions }) =>
      positions.some((position) => filledCount(position) > 0)
    )
  );
  if (staffed.length < FEWEST_PLANS) {
    return null;
  }
  const usual = new Map<string, UsualPosition>();
  for (const group of staffed.flat()) {
    for (const position of group.positions) {
      const key = usualKey(group, position);
      const filled = filledCount(position);
      const most = usual.get(key);
      usual.set(key, {
        key,
        filled: Math.max(most?.filled ?? 0, filled),
        asked: Math.max(most?.asked ?? 0, filled + neededOf(position)),
      });
    }
  }
  return [...usual.values()].filter(({ asked }) => asked > 0);
};

/**
 * A plan's positions with the spots recent plans left open moved to `usuallyOpenCount`. More
 * spots than any recent plan asked for were added on purpose, so those stay open, as does every
 * spot of a position none of them had. Nothing moves while `usual` is unknown.
 */
export const foldUsuallyOpen = (
  groups: readonly TeamPositionGroup[],
  usual: readonly UsualPosition[] | null | undefined
): TeamPositionGroup[] => {
  if (usual === null || usual === undefined) {
    return [...groups];
  }
  const byKey = new Map(usual.map((position) => [position.key, position]));
  return groups.map((group) => ({
    ...group,
    positions: group.positions.map((position) => {
      const { filled = 0, asked = 0 } =
        byKey.get(usualKey(group, position)) ?? {};
      const now = filledCount(position);
      const needed = neededOf(position);
      const added = Math.max(0, now + needed - asked);
      // People past what is usual are on the added spots, so those close as they fill.
      const open = Math.min(needed, Math.max(0, filled + added - now));
      return open === needed
        ? position
        : {
            ...position,
            neededCount: open,
            usuallyOpenCount: needed - open,
          };
    }),
  }));
};

/** Every open slot, usual or not: what Planning Center itself would show. */
export const allOpenSlots = (position: TeamPosition): number =>
  neededOf(position) + (position.usuallyOpenCount ?? 0);

export const countUsuallyOpen = (positions: readonly TeamPosition[]): number =>
  positions.reduce(
    (sum, { usuallyOpenCount = 0 }) => sum + usuallyOpenCount,
    0
  );

/** Nothing here needs anyone: no one is on it, and its spots are usually left open. */
export const isUsuallyLeftOpen = (position: TeamPosition): boolean =>
  (position.usuallyOpenCount ?? 0) > 0 &&
  neededOf(position) === 0 &&
  filledCount(position) === 0 &&
  (position.declinedPeople ?? []).length === 0;

/** Only the spots usually left open, as a position of its own; null when there are none. */
export const usuallyOpenPart = ({
  filledPeople: _people,
  filledConfirmedCount: _confirmed,
  filledPendingCount: _pending,
  declinedPeople: _declined,
  usuallyOpenCount = 0,
  ...position
}: TeamPosition): TeamPosition | null =>
  usuallyOpenCount === 0
    ? null
    : { ...position, neededCount: usuallyOpenCount };

/** Open spots to add to a plan for one position. */
export interface UsualSpot {
  readonly teamId: string;
  readonly positionId: string;
  readonly positionName: string;
  readonly quantity: number;
}

export interface UsualTeamSpots {
  readonly teamId: string;
  readonly teamName: string;
  readonly spots: readonly UsualSpot[];
}

export interface UsualSpots {
  readonly teams: readonly UsualTeamSpots[];
  /** Teams recent plans had people on that can't be opened here, by name. */
  readonly splitTeamNames: readonly string[];
}

/**
 * The spots a plan with no positions would need to be like recent ones: as many as they had
 * people, not as many as they asked for. A position the service type no longer has is left out,
 * and so is a team whose people are scheduled by service time, whose spots need one each.
 */
export const usualSpots = (
  usual: readonly UsualPosition[],
  all: readonly TeamPositionGroup[]
): UsualSpots => {
  const filledByKey = new Map(usual.map(({ key, filled }) => [key, filled]));
  const teams: UsualTeamSpots[] = [];
  const splitTeamNames: string[] = [];
  for (const { teamId, teamName, splitByTime, positions } of all) {
    const spots = positions.flatMap((position): UsualSpot[] => {
      const quantity = filledByKey.get(usualKey({ teamId }, position)) ?? 0;
      return quantity === 0
        ? []
        : [
            {
              teamId,
              positionId: position.id,
              positionName: position.name,
              quantity,
            },
          ];
    });
    if (spots.length > 0 && splitByTime === true) {
      splitTeamNames.push(teamName);
    } else if (spots.length > 0) {
      teams.push({ teamId, teamName, spots });
    }
  }
  return { teams, splitTeamNames };
};

export const countSpots = (spots: readonly UsualSpot[]): number =>
  spots.reduce((sum, { quantity }) => sum + quantity, 0);
