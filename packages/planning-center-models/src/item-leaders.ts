/** Who leads each item, named from the plan's team: assignments carry only ids. */
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import {
  isSongLeaderPosition,
  mayLeadSongs,
} from "@pcobooster/planning-center-models/plan-leaders";
import type {
  PlanItem,
  PlanItemLeader,
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

export interface ItemLeader {
  /** A person's name, or a position's while nobody is in it. Null when neither is on the plan. */
  name: string | null;
  /** `open` is a position waiting for someone; `away` is a leader the plan's team doesn't have. */
  status: "scheduled" | "declined" | "open" | "away";
}

const AWAY: ItemLeader = { name: null, status: "away" };

const personLeader = (
  personId: string,
  positions: readonly TeamPosition[]
): ItemLeader => {
  const scheduled = positions
    .flatMap(({ filledPeople }) => filledPeople ?? [])
    .find((person) => person.personId === personId);
  if (scheduled !== undefined) {
    return { name: scheduled.name, status: "scheduled" };
  }
  const declined = positions
    .flatMap(({ declinedPeople }) => declinedPeople ?? [])
    .find((person) => person.personId === personId);
  return declined === undefined
    ? AWAY
    : { name: declined.name, status: "declined" };
};

const positionLeaders = (
  positionId: string,
  positions: readonly TeamPosition[]
): ItemLeader[] => {
  const position = positions.find(({ id }) => id === positionId);
  if (position === undefined) {
    return [AWAY];
  }
  const people = position.filledPeople ?? [];
  return people.length === 0
    ? [{ name: position.name, status: "open" }]
    : people.map(({ name }) => ({ name, status: "scheduled" }));
};

const leadersOf = (
  { kind, id }: PlanItemLeader,
  positions: readonly TeamPosition[]
): ItemLeader[] =>
  kind === "person"
    ? [personLeader(id, positions)]
    : positionLeaders(id, positions);

/**
 * Nobody until the team has loaded. Someone assigned by name and through their position leads
 * once, not twice.
 */
export const itemLeaders = (
  item: PlanItem,
  groups: readonly TeamPositionGroup[] | null
): ItemLeader[] => {
  if (groups === null) {
    return [];
  }
  const positions = groups.flatMap((group) => group.positions);
  const leaders = (item.leaders ?? []).flatMap((leader) =>
    leadersOf(leader, positions)
  );
  return [
    ...new Map(
      leaders.map((leader) => [`${leader.status}:${leader.name}`, leader])
    ).values(),
  ];
};

export const isSameLeader = (a: PlanItemLeader, b: PlanItemLeader): boolean =>
  a.kind === b.kind && a.id === b.id;

/** The item with someone put in charge of it, or taken off. */
export const withLeader = (
  item: PlanItem,
  leader: PlanItemLeader,
  leads: boolean
): PlanItem => {
  const others = (item.leaders ?? []).filter(
    (current) => !isSameLeader(current, leader)
  );
  return { ...item, leaders: leads ? [...others, leader] : others };
};

export interface LeaderChoice extends ItemLeader {
  leader: PlanItemLeader;
  /** Their position on the plan. */
  position: string | null;
  leads: boolean;
}

export interface LeaderChoices {
  /** The people likeliest to lead it: for a song, whoever leads or sings that day. */
  likely: LeaderChoice[];
  others: LeaderChoice[];
}

/**
 * Who could lead an item: everyone on the plan, once each, in the order of its teams, a
 * worship leader first for a song. A leader who isn't there to do it follows, to be taken off.
 */
export const leaderChoices = (
  item: PlanItem,
  groups: readonly TeamPositionGroup[]
): LeaderChoices => {
  const positions = groups.flatMap(({ teamName, positions: inTeam }) =>
    inTeam.map((position) => ({ position, teamName }))
  );
  const leaders = item.leaders ?? [];
  const likely = new Map<string, LeaderChoice>();
  const others = new Map<string, LeaderChoice>();
  for (const { position, teamName } of positions) {
    const mayLead = item.song === null || mayLeadSongs(position.name, teamName);
    for (const { personId, name } of position.filledPeople ?? []) {
      if (!isNonEmptyString(personId)) {
        continue;
      }
      const leader: PlanItemLeader = { kind: "person", id: personId };
      const choices = mayLead ? likely : others;
      if (!choices.has(personId)) {
        choices.set(personId, {
          leader,
          name,
          status: "scheduled",
          position: position.name,
          leads: leaders.some((current) => isSameLeader(current, leader)),
        });
      }
    }
  }
  const absent = leaders.flatMap((leader): LeaderChoice[] =>
    leader.kind === "person" && (likely.has(leader.id) || others.has(leader.id))
      ? []
      : leadersOf(
          leader,
          positions.map(({ position }) => position)
        )
          .slice(0, 1)
          .map((shown) => ({
            ...shown,
            // Whoever is in the position today, the position is what leads.
            name:
              leader.kind === "position"
                ? (positions.find(({ position }) => position.id === leader.id)
                    ?.position.name ?? null)
                : shown.name,
            leader,
            position: null,
            leads: true,
          }))
  );
  const rank = ({ position }: LeaderChoice): number =>
    item.song !== null && isSongLeaderPosition(position ?? "") ? 0 : 1;
  return {
    likely: [
      ...[...likely.values()].toSorted((a, b) => rank(a) - rank(b)),
      ...absent,
    ],
    others: [...others].flatMap(([personId, choice]) =>
      likely.has(personId) ? [] : [choice]
    ),
  };
};
