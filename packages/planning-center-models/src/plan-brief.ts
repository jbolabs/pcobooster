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
import { tempoLabel } from "@pcobooster/planning-center-models/song-library";
import type {
  PlanItem,
  PlanItemNote,
  PlanTime,
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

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
  /** When it starts in the first service; null when that can't be worked out. */
  startsAt: Date | null;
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

/** A song always takes time, so one without a length hides when everything after it starts. */
const hidesClock = (item: PlanItem): boolean =>
  item.itemType === "song" && secondsOf(item) === 0;

/**
 * When each item starts, counting on from the service's start and, for items before the
 * service, back from it. Headers have no time of their own.
 */
const startTimes = (
  ordered: readonly PlanItem[],
  serviceStart: Date | null
): Map<string, Date> => {
  const starts = new Map<string, Date>();
  if (serviceStart === null) {
    return starts;
  }
  const before = ordered.filter((item) => item.servicePosition === "pre");
  let clock = serviceStart.getTime();
  for (const item of before.toReversed()) {
    if (hidesClock(item)) {
      break;
    }
    clock -= secondsOf(item) * SECOND_MS;
    if (item.itemType !== "header") {
      starts.set(item.id, new Date(clock));
    }
  }
  clock = serviceStart.getTime();
  const during = ordered.filter((item) => item.servicePosition === "during");
  const after = ordered.filter((item) => item.servicePosition === "post");
  for (const item of [...during, ...after]) {
    if (item.itemType !== "header") {
      starts.set(item.id, new Date(clock));
    }
    if (hidesClock(item)) {
      break;
    }
    clock += secondsOf(item) * SECOND_MS;
  }
  return starts;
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
  const firstService =
    summarizeTimes(times).times.find((time) => time.timeType === "service") ??
    null;
  const starts = startTimes(ordered, firstService?.startsAt ?? null);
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
    startsAt: starts.get(item.id) ?? null,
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

/** "9:00 AM service": which service the order's clock follows, when the plan has more than one. */
export const briefClockLabel = (
  times: readonly PlanTime[],
  timeZone: string
): string | null => {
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
