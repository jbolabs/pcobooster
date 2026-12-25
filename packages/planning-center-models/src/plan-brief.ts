import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { itemLeaders } from "@pcobooster/planning-center-models/item-leaders";
import type { ItemLeader } from "@pcobooster/planning-center-models/item-leaders";
import {
  formatTimeOfDay,
  keyLabelOf,
  summarizeTimes,
} from "@pcobooster/planning-center-models/plan-overview";
import {
  keyChangeNote,
  keyTransitions,
} from "@pcobooster/planning-center-models/plan-set-insights";
/**
 * What someone who steps in late to lead needs from a plan, on one page: when things start,
 * the order with its cues, and who is serving.
 */
import { servicePartsOf } from "@pcobooster/planning-center-models/service-parts";
import { tempoLabel } from "@pcobooster/planning-center-models/song-library";
import { spareIdsOf } from "@pcobooster/planning-center-models/spare-items";
import type {
  PlanItem,
  PlanItemNote,
  PlanTime,
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { warmUpIdOf } from "@pcobooster/planning-center-models/warm-up";

export interface BriefTime {
  id: string;
  /** The time's own name, or "Rehearsal" and the like when it has none. */
  name: string;
  startsAt: Date;
  /** Who is called, by team or position; empty when that is everyone or the time doesn't say. */
  called: string[];
}

export interface BriefItem {
  id: string;
  kind: "header" | "song" | "item";
  title: string;
  /** The library song and the arrangement and key it is played in; null when it isn't one. */
  song: {
    id: string;
    arrangementId: string | null;
    keyId: string | null;
  } | null;
  /** When it starts, in the first service that has it; null when that can't be worked out. */
  startsAt: Date | null;
  /** Whether that is a guess, because a song before it has no length. */
  isStartAbout: boolean;
  length: number | null;
  key: string | null;
  /** Arrangement name, tempo, and meter. */
  arrangement: string;
  /** The song's sections in the order this plan sings them. */
  sequence: readonly string[];
  /** "B to Bb: a hard jump", when the key change into this song is hard. */
  keyChange: string | null;
  description: string;
  /** Who leads it; empty until the team has loaded. */
  leaders: readonly ItemLeader[];
  notes: readonly PlanItemNote[];
}

export interface BriefPerson {
  id: string;
  name: string;
  confirmed: boolean;
}

export interface BriefPosition {
  id: string;
  name: string;
  people: BriefPerson[];
  openCount: number;
}

export interface BriefTeam {
  id: string;
  name: string;
  positions: BriefPosition[];
}

const SECOND_MS = 1000;

const timeTypeNames: Record<PlanTime["timeType"], string> = {
  service: "Service",
  rehearsal: "Rehearsal",
  other: "Other",
};

const secondsOf = (item: PlanItem): number =>
  item.itemType === "header" ? 0 : Math.max(0, item.length ?? 0);

interface Start {
  readonly at: Date;
  /** A length before it had to be guessed. */
  readonly isAbout: boolean;
}

/** Seconds a song without a length will take, by item id; null when too few songs have one to go by. */
const guessLengths = (
  ordered: readonly PlanItem[]
): ReadonlyMap<string, number> | null => {
  const warmUpId = warmUpIdOf(ordered);
  const songs = ordered.filter(
    ({ id, itemType }) => itemType === "song" && id !== warmUpId
  );
  const known = songs.flatMap((song) => secondsOf(song) || []);
  if (known.length * 2 < songs.length) {
    return null;
  }
  const average =
    known.reduce((sum, seconds) => sum + seconds, 0) / known.length;
  const guesses = new Map<string, number>();
  for (const song of songs) {
    if (secondsOf(song) === 0) {
      const usual = song.arrangement?.length ?? 0;
      guesses.set(song.id, usual > 0 ? usual : average);
    }
  }
  return guesses;
};

/** Whether so few of the items between the songs have a length that a missing one means unplanned. */
const areItemsUnplanned = (ordered: readonly PlanItem[]): boolean => {
  const between = ordered.filter(
    ({ itemType }) => itemType !== "header" && itemType !== "song"
  );
  return (
    between.filter((item) => secondsOf(item) > 0).length * 2 < between.length
  );
};

/**
 * When each item starts, counting on from the service's start and, for items before the service,
 * back from it. Headers and a warm-up have no time of their own. A song without a
 * length takes a guessed one. Without a guess the clock stops there, because a song always takes
 * time; it also stops at any item without a length when most of them have none.
 */
const startTimes = (
  ordered: readonly PlanItem[],
  serviceStart: Date,
  guesses: ReadonlyMap<string, number> | null,
  warmUpId: string | null,
  itemsUnplanned: boolean
): [string, Start][] => {
  const starts: [string, Start][] = [];
  const stopsClock = (item: PlanItem): boolean => {
    if (
      item.itemType === "header" ||
      item.id === warmUpId ||
      secondsOf(item) > 0
    ) {
      return false;
    }
    return item.itemType === "song" ? guesses === null : itemsUnplanned;
  };
  const before = ordered.filter((item) => item.servicePosition === "pre");
  let clock = serviceStart.getTime();
  let isAbout = false;
  for (const item of before.toReversed()) {
    if (stopsClock(item)) {
      break;
    }
    isAbout ||= guesses?.has(item.id) ?? false;
    clock -= (guesses?.get(item.id) ?? secondsOf(item)) * SECOND_MS;
    if (item.itemType !== "header" && item.id !== warmUpId) {
      starts.push([item.id, { at: new Date(clock), isAbout }]);
    }
  }
  clock = serviceStart.getTime();
  isAbout = false;
  const during = ordered.filter((item) => item.servicePosition === "during");
  const after = ordered.filter((item) => item.servicePosition === "post");
  for (const item of [...during, ...after]) {
    if (item.itemType !== "header" && item.id !== warmUpId) {
      starts.push([item.id, { at: new Date(clock), isAbout }]);
    }
    if (stopsClock(item)) {
      break;
    }
    isAbout ||= guesses?.has(item.id) ?? false;
    clock += (guesses?.get(item.id) ?? secondsOf(item)) * SECOND_MS;
  }
  return starts;
};

/** The clock runs from the first service, or afresh in each one the order holds. */
const clockOf = (
  order: readonly PlanItem[],
  times: readonly PlanTime[]
): ReadonlyMap<string, Start> => {
  const firstService = summarizeTimes(times).times.find(
    ({ timeType }) => timeType === "service"
  );
  if (firstService === undefined) {
    return new Map();
  }
  const spareIds = spareIdsOf(order);
  const ordered = order.filter(({ id }) => !spareIds.has(id));
  const guesses = guessLengths(ordered);
  const itemsUnplanned = areItemsUnplanned(ordered);
  const warmUpId = warmUpIdOf(ordered);
  const parts = servicePartsOf(ordered, times) ?? [
    { time: firstService, items: ordered },
  ];
  return new Map(
    parts.flatMap(({ time, items }) =>
      startTimes(items, time.startsAt, guesses, warmUpId, itemsUnplanned)
    )
  );
};

const sequenceOf = (item: PlanItem): readonly string[] =>
  item.customArrangementSequence.length > 0
    ? item.customArrangementSequence
    : (item.arrangement?.sequence ?? []);

const titleOf = (item: PlanItem): string => {
  const title = item.title.trim();
  return title === "" ? (item.song?.title ?? "Untitled") : title;
};

const kindOf = (item: PlanItem): BriefItem["kind"] =>
  item.itemType === "header" || item.itemType === "song"
    ? item.itemType
    : "item";

/** Planning Center names a song's first arrangement "Default Arrangement", which says nothing. */
const arrangementNameOf = (item: PlanItem): string => {
  const name = item.arrangement?.name.trim() ?? "";
  return /^default(?: arrangement)?$/iu.test(name) ? "" : name;
};

export const briefOrder = (
  items: readonly PlanItem[],
  times: readonly PlanTime[],
  groups: readonly TeamPositionGroup[] | null = null
): BriefItem[] => {
  const ordered = items.toSorted((a, b) => a.sequence - b.sequence);
  const starts = clockOf(ordered, times);
  const keyChanges = new Map(
    keyTransitions(ordered).map((transition) => [
      transition.toItemId,
      keyChangeNote(transition),
    ])
  );
  return ordered.map((item) => ({
    id: item.id,
    kind: kindOf(item),
    title: titleOf(item),
    song:
      item.song === null
        ? null
        : {
            id: item.song.id,
            arrangementId: item.arrangement?.id ?? null,
            keyId: item.key?.id ?? null,
          },
    startsAt: starts.get(item.id)?.at ?? null,
    isStartAbout: starts.get(item.id)?.isAbout ?? false,
    length: secondsOf(item) || null,
    key: keyLabelOf(item.key),
    arrangement: [
      arrangementNameOf(item),
      tempoLabel(item.arrangement ?? undefined),
    ]
      .filter((part) => part !== "")
      .join(" · "),
    sequence: sequenceOf(item),
    keyChange: keyChanges.get(item.id) ?? null,
    description: item.description.trim(),
    leaders: itemLeaders(item, groups),
    notes: item.notes ?? [],
  }));
};

const briefPosition = (position: TeamPosition): BriefPosition => ({
  id: position.id,
  name: position.name,
  people: (position.filledPeople ?? []).map((person) => ({
    id: person.planPersonId,
    name: person.name,
    confirmed: person.status === "confirmed",
  })),
  openCount: Math.max(0, position.neededCount ?? 0),
});

/** Teams with someone serving or a spot to fill; positions nobody asked for drop out. */
export const briefTeams = (groups: readonly TeamPositionGroup[]): BriefTeam[] =>
  groups.flatMap((group) => {
    const positions = group.positions.flatMap((position) => {
      const brief = briefPosition(position);
      return brief.people.length > 0 || brief.openCount > 0 ? [brief] : [];
    });
    return positions.length === 0
      ? []
      : [{ id: group.teamId, name: group.teamName, positions }];
  });

export const briefTimes = (
  times: readonly PlanTime[],
  groups: readonly TeamPositionGroup[]
): BriefTime[] => {
  const serving = briefTeams(groups);
  return summarizeTimes(times).times.map((time) => {
    const teams = new Set(time.assignedTeamIds);
    const positions = new Set(time.assignedPositionIds);
    const callsEveryone = serving.every(({ id }) => teams.has(id));
    return {
      id: time.id,
      name: time.name.trim() || timeTypeNames[time.timeType],
      startsAt: time.startsAt,
      called: callsEveryone
        ? []
        : serving.flatMap((team) =>
            teams.has(team.id)
              ? [team.name]
              : team.positions.flatMap((position) =>
                  positions.has(position.id) ? [position.name] : []
                )
          ),
    };
  });
};

/** "10:25 AM", or "~10:25 AM" when that is a guess; null when it can't be worked out. */
export const briefStartLabel = (
  { startsAt, isStartAbout }: BriefItem,
  timeZone: string
): string | null =>
  startsAt === null
    ? null
    : `${isStartAbout ? "~" : ""}${formatTimeOfDay(startsAt, timeZone)}`;

/**
 * "9:00 AM service": which service the order's clock follows, when the plan has more than one.
 * Null when the order holds them all, because the clock then follows each.
 */
export const briefClockLabel = (
  items: readonly PlanItem[],
  times: readonly PlanTime[],
  timeZone: string
): string | null => {
  if (servicePartsOf(items, times) !== null) {
    return null;
  }
  const [first, second] = summarizeTimes(times).times.filter(
    ({ timeType }) => timeType === "service"
  );
  return first === undefined || second === undefined
    ? null
    : `${formatTimeOfDay(first.startsAt, timeZone)} service`;
};

const seatText = ({ name, people, openCount }: BriefPosition): string => {
  const names = people.map((person) =>
    person.confirmed ? person.name : `${person.name} (not confirmed)`
  );
  const open = openCount === 0 ? [] : [`${openCount} open`];
  return `${name}: ${[...names, ...open].join(", ")}`;
};

/** "Way Maker (E), led by Sam Rivera"; a leader who can't lead is left for the plan itself. */
const songText = ({ title, key, leaders }: BriefItem): string => {
  const names = leaders.flatMap(({ name, status }) => {
    if (name === null || status === "declined") {
      return [];
    }
    return [status === "open" ? `${name} (open)` : name];
  });
  return [
    key === null ? title : `${title} (${key})`,
    ...(names.length === 0 ? [] : [`led by ${names.join(" and ")}`]),
  ].join(", ");
};

/**
 * The plan as a message for a group chat: when to come, the songs with their keys, and who is
 * serving. Plain lines, since each chat app formats text its own way.
 */
export const briefText = (
  heading: { title: string; detail: string },
  items: readonly PlanItem[],
  times: readonly PlanTime[],
  groups: readonly TeamPositionGroup[],
  timeZone: string
): string => {
  const listedTimes = briefTimes(times, groups).map((time) => ({
    ...time,
    day: formatCalendarDateLabel(time.startsAt, timeZone, "weekdayMonthDay"),
  }));
  const manyDays = new Set(listedTimes.map(({ day }) => day)).size > 1;
  const songs = briefOrder(items, times, groups).filter(
    ({ kind }) => kind === "song"
  );
  const blocks = [
    [heading.title, heading.detail],
    listedTimes.map(({ day, startsAt, name, called }) =>
      [
        manyDays ? `${day},` : "",
        `${formatTimeOfDay(startsAt, timeZone)}:`,
        name,
        called.length === 0 ? "" : `(${called.join(", ")})`,
      ]
        .filter((part) => part !== "")
        .join(" ")
    ),
    songs.length === 0 ? [] : ["Songs", ...songs.map(songText)],
    ...briefTeams(groups).map(({ name, positions }) => [
      name,
      ...positions.map(seatText),
    ]),
  ];
  return blocks
    .flatMap((lines) => (lines.length === 0 ? [] : [lines.join("\n")]))
    .join("\n\n");
};
