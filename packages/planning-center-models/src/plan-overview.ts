import {
  groupSpares,
  sparesOf,
} from "@pcobooster/planning-center-models/spare-items";
import type { SpareSongs } from "@pcobooster/planning-center-models/spare-items";
import type {
  PlanItem,
  PlanTime,
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { warmUpIdOf } from "@pcobooster/planning-center-models/warm-up";

import { countPeople, unansweredAssignments } from "./people-to-check";
import { collectUnnotifiedPeople } from "./scheduling-notifications";

export type PlanView =
  | "overview"
  | "lineup"
  | "plan"
  | "times"
  | "assign"
  | "practice"
  | "brief";

/** A position that still needs people, as a link target into Assign. */
export interface OpenPosition {
  teamId: string;
  teamName: string;
  positionId: string;
  positionName: string;
  source: TeamPosition["source"];
  openCount: number;
}

export interface TeamStaffing {
  teamId: string;
  teamName: string;
  confirmed: number;
  pending: number;
  open: number;
}

export interface PlanStaffing {
  confirmed: number;
  pending: number;
  open: number;
  /** Confirmed, pending, and open slots together. */
  total: number;
  /** People whose scheduling email is prepared but unsent. */
  unnotified: number;
  /** People who haven't answered, however many positions each has. */
  unanswered: number;
  teams: TeamStaffing[];
  openPositions: OpenPosition[];
  /** Positions with spots recent plans left open too, which the counts above leave out. */
  usuallyOpenPositions: OpenPosition[];
}

/** Counts filled and open slots per team; teams with nothing requested or scheduled drop out. */
export const summarizeStaffing = (
  groups: readonly TeamPositionGroup[]
): PlanStaffing => {
  const teams: TeamStaffing[] = [];
  const openPositions: OpenPosition[] = [];
  const usuallyOpenPositions: OpenPosition[] = [];
  for (const group of groups) {
    const team: TeamStaffing = {
      teamId: group.teamId,
      teamName: group.teamName,
      confirmed: 0,
      pending: 0,
      open: 0,
    };
    for (const position of group.positions) {
      const openCount = Math.max(0, position.neededCount ?? 0);
      team.confirmed += position.filledConfirmedCount ?? 0;
      team.pending += position.filledPendingCount ?? 0;
      team.open += openCount;
      const ref = {
        teamId: group.teamId,
        teamName: group.teamName,
        positionId: position.id,
        positionName: position.name,
        source: position.source,
      };
      if (openCount > 0) {
        openPositions.push({ ...ref, openCount });
      }
      const usuallyOpen = position.usuallyOpenCount ?? 0;
      if (usuallyOpen > 0) {
        usuallyOpenPositions.push({ ...ref, openCount: usuallyOpen });
      }
    }
    if (team.confirmed + team.pending + team.open > 0) {
      teams.push(team);
    }
  }
  const confirmed = teams.reduce((sum, team) => sum + team.confirmed, 0);
  const pending = teams.reduce((sum, team) => sum + team.pending, 0);
  const open = teams.reduce((sum, team) => sum + team.open, 0);
  return {
    confirmed,
    pending,
    open,
    total: confirmed + pending + open,
    unnotified: collectUnnotifiedPeople(groups).length,
    unanswered: countPeople(unansweredAssignments(groups)),
    teams,
    openPositions,
    usuallyOpenPositions,
  };
};

export interface PlanSong {
  id: string;
  /** The song in the library, and the arrangement and key the plan uses; null for an unlinked item. */
  songId: string | null;
  arrangementId: string | null;
  keyId: string | null;
  title: string;
  /** "G", or "G to A" when the song modulates; null when the item has no key. */
  keyLabel: string | null;
  length: number | null;
}

export interface PlanOrder {
  /** What the church sings: a warm-up kept as a song isn't one of them, nor is a backup. */
  songs: PlanSong[];
  /** Songs under a header such as "Backup". */
  spares: SpareSongs<PlanSong>[];
  /** Of the songs and the backups, since the team has to be ready for both. */
  songsWithoutKey: number;
  /** Songs during the service whose length nobody has set, so `serviceLength` leaves them out. */
  songsWithoutLength: number;
  /** Seconds of items during the service; pre- and post-service items don't count. */
  serviceLength: number;
  itemCount: number;
}

export const keyLabelOf = (key: PlanItem["key"]): string | null => {
  const start = key?.startingKey ?? null;
  if (start === null || start === "") {
    return null;
  }
  const end = key?.endingKey ?? null;
  return end === null || end === "" || end === start
    ? start
    : `${start} to ${end}`;
};

/**
 * A key option's key and its description (Planning Center's key name, often whose key it
 * is), dropping the description when it is missing or only repeats the key.
 */
export interface KeyOptionParts {
  label: string;
  description: string | null;
}

export const keyOptionPartsOf = (
  key: NonNullable<PlanItem["key"]>
): KeyOptionParts => {
  const label = keyLabelOf(key);
  const description = key.name.trim();
  if (label === null) {
    return { label: description, description: null };
  }
  const repeatsKey =
    description === "" ||
    description === label ||
    description === `${key.startingKey} -> ${key.endingKey}`;
  return { label, description: repeatsKey ? null : description };
};

/** Key picker label: "{key}: {description}", dropping whichever part is missing or redundant. */
export const keyOptionLabelOf = (key: NonNullable<PlanItem["key"]>): string => {
  const { label, description } = keyOptionPartsOf(key);
  return description === null ? label : `${label}: ${description}`;
};

export const summarizeOrder = (items: readonly PlanItem[]): PlanOrder => {
  const ordered = items.toSorted((a, b) => a.sequence - b.sequence);
  const warmUpId = warmUpIdOf(ordered);
  const spares = sparesOf(ordered);
  const songs: PlanSong[] = [];
  const aside: PlanSong[] = [];
  for (const item of ordered) {
    if (item.itemType === "song" && item.id !== warmUpId) {
      (spares.has(item.id) ? aside : songs).push({
        id: item.id,
        songId: item.song?.id ?? null,
        arrangementId: item.arrangement?.id ?? null,
        keyId: item.key?.id ?? null,
        title: item.song?.title ?? item.title,
        keyLabel: keyLabelOf(item.key),
        length: item.length,
      });
    }
  }
  const during = ordered.filter(
    (item) =>
      item.servicePosition === "during" &&
      item.itemType !== "header" &&
      !spares.has(item.id)
  );
  return {
    songs,
    spares: groupSpares(aside, spares),
    songsWithoutKey: [...songs, ...aside].filter(
      ({ id, keyLabel }) => keyLabel === null && spares.get(id) !== "To learn"
    ).length,
    songsWithoutLength: during.filter(
      (item) =>
        item.itemType === "song" &&
        item.id !== warmUpId &&
        (item.length ?? 0) <= 0
    ).length,
    serviceLength: during.reduce(
      (sum, item) => sum + Math.max(0, item.length ?? 0),
      0
    ),
    itemCount: ordered.filter((item) => item.itemType !== "header").length,
  };
};

export interface PlanSchedule {
  /** Every time in start order. */
  times: PlanTime[];
  serviceCount: number;
  rehearsalCount: number;
}

export const summarizeTimes = (times: readonly PlanTime[]): PlanSchedule => ({
  times: times.toSorted((a, b) => a.startsAt.getTime() - b.startsAt.getTime()),
  serviceCount: times.filter((time) => time.timeType === "service").length,
  rehearsalCount: times.filter((time) => time.timeType === "rehearsal").length,
});

const MS_PER_SECOND = 1000;

/** Past this many times the slot, an order holds several services rather than running over. */
const SEVERAL_SERVICES = 1.5;

/**
 * Seconds a service has for the `planned` seconds of its order, from its start to its end. Null
 * when no service time has an end, and when the plan seems to hold several services' orders in
 * one, such as a morning and an evening: their lengths differ, or the order is far too long for
 * either. Nothing on an item says which service it is for, so nobody can tell what fits.
 */
export const serviceSlot = (
  times: readonly PlanTime[],
  planned: number
): number | null => {
  const slots = times.flatMap(({ timeType, startsAt, endsAt }) => {
    const seconds =
      endsAt === null
        ? 0
        : (endsAt.getTime() - startsAt.getTime()) / MS_PER_SECOND;
    return timeType === "service" && seconds > 0 ? [seconds] : [];
  });
  const [slot] = slots;
  const holdsSeveral =
    slots.length > 1 &&
    (slots.some((seconds) => seconds !== slot) ||
      planned >= (slot ?? 0) * SEVERAL_SERVICES);
  return slot === undefined || holdsSeveral ? null : slot;
};

export type ReadinessState = "done" | "todo";

export interface ReadinessCheck {
  id:
    | "positions"
    | "notifications"
    | "responses"
    | "songs"
    | "keys"
    | "files"
    | "length"
    | "times"
    | "conflicts";
  state: ReadinessState;
  label: string;
  view: PlanView;
}

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

const staffingChecks = (staffing: PlanStaffing): ReadinessCheck[] => {
  if (staffing.total === 0) {
    return [
      {
        id: "positions",
        state: "todo",
        label: "No one is scheduled yet",
        view: "assign",
      },
    ];
  }
  const checks: ReadinessCheck[] = [
    staffing.open > 0
      ? {
          id: "positions",
          state: "todo",
          label: `${plural(staffing.open, "position needs", "positions need")} someone`,
          view: "assign",
        }
      : {
          id: "positions",
          state: "done",
          label:
            staffing.usuallyOpenPositions.length === 0
              ? "Every position is filled"
              : "Every usual position is filled",
          view: "lineup",
        },
  ];
  if (staffing.unnotified > 0) {
    checks.push({
      id: "notifications",
      state: "todo",
      label: `${plural(staffing.unnotified, "person hasn’t", "people haven’t")} been notified`,
      view: "lineup",
    });
  }
  if (staffing.unanswered > 0) {
    checks.push({
      id: "responses",
      state: "todo",
      label: `${plural(staffing.unanswered, "person hasn’t", "people haven’t")} responded`,
      view: "lineup",
    });
  } else if (staffing.confirmed > 0) {
    checks.push({
      id: "responses",
      state: "done",
      label: "Everyone scheduled has confirmed",
      view: "lineup",
    });
  }
  return checks;
};

const orderChecks = (order: PlanOrder): ReadinessCheck[] => {
  if (order.songs.length === 0) {
    return [
      { id: "songs", state: "todo", label: "No songs yet", view: "plan" },
    ];
  }
  return [
    {
      id: "songs",
      state: "done",
      label: `${plural(order.songs.length, "song", "songs")} planned`,
      view: "plan",
    },
    order.songsWithoutKey > 0
      ? {
          id: "keys",
          state: "todo",
          label: `${plural(order.songsWithoutKey, "song has", "songs have")} no key`,
          view: "plan",
        }
      : {
          id: "keys",
          state: "done",
          label: "Every song has a key",
          view: "plan",
        },
  ];
};

const timeChecks = (schedule: PlanSchedule): ReadinessCheck[] => [
  schedule.serviceCount === 0
    ? { id: "times", state: "todo", label: "No service times", view: "times" }
    : {
        id: "times",
        state: "done",
        label:
          schedule.rehearsalCount === 0
            ? plural(schedule.serviceCount, "service time", "service times")
            : `${plural(schedule.serviceCount, "service time", "service times")} and ${plural(schedule.rehearsalCount, "rehearsal", "rehearsals")}`,
        view: "times",
      },
];

/** Shown only when there is something to look at, like the people who may not make it. */
const fileChecks = (songsWithoutFiles: number): ReadinessCheck[] =>
  songsWithoutFiles === 0
    ? []
    : [
        {
          id: "files",
          state: "todo",
          label: `${plural(songsWithoutFiles, "song has", "songs have")} no files`,
          view: "plan",
        },
      ];

/** "1:05:00" or "42:10"; null for no length. */
export const formatDuration = (seconds: number): string | null => {
  const total = Math.max(0, Math.floor(seconds));
  if (total === 0) {
    return null;
  }
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}`
    : `${minutes}:${rest}`;
};

/** A service whose order is longer than the time it has. */
export interface ServiceOverrun {
  /** "6:00 PM", when the order holds several services. */
  readonly service: string | null;
  readonly seconds: number;
}

/** Shown only when something has to be cut. */
const lengthChecks = (tooLong: readonly ServiceOverrun[]): ReadinessCheck[] => {
  const [first] = tooLong;
  if (first === undefined) {
    return [];
  }
  const name =
    first.service === null ? "The service" : `The ${first.service} service`;
  return [
    {
      id: "length",
      state: "todo",
      label:
        tooLong.length > 1
          ? `${tooLong.length} services are too long`
          : `${name} is ${formatDuration(first.seconds) ?? ""} too long`,
      view: "plan",
    },
  ];
};

/** Shown only when there is something to look at, and last, so arriving late moves nothing. */
const conflictChecks = (peopleInConflict: number): ReadinessCheck[] =>
  peopleInConflict === 0
    ? []
    : [
        {
          id: "conflicts",
          state: "todo",
          label: `${plural(peopleInConflict, "person", "people")} may not make it`,
          view: "lineup",
        },
      ];

/**
 * What still needs doing before the plan is ready, from whichever parts have loaded. A part
 * that hasn't loaded yet contributes no checks rather than a guess.
 */
export const buildReadinessChecks = ({
  staffing,
  order,
  schedule,
  tooLong = [],
  songsWithoutFiles = 0,
  peopleInConflict = 0,
}: {
  staffing: PlanStaffing | null;
  order: PlanOrder | null;
  schedule: PlanSchedule | null;
  /** The services that don't fit their time. */
  tooLong?: readonly ServiceOverrun[];
  /** Songs known to have no chart, recording or other file. */
  songsWithoutFiles?: number;
  /** People found so far who blocked the day out or serve elsewhere at the same time. */
  peopleInConflict?: number;
}): ReadinessCheck[] => [
  ...(staffing ? staffingChecks(staffing) : []),
  ...(order ? orderChecks(order) : []),
  ...(schedule ? timeChecks(schedule) : []),
  ...lengthChecks(tooLong),
  ...fileChecks(songsWithoutFiles),
  ...conflictChecks(peopleInConflict),
];

const timeOfDayFormatters = new Map<string, Intl.DateTimeFormat>();

/** "9:30 AM" in the organization's zone. */
export const formatTimeOfDay = (instant: Date, timeZone: string): string => {
  const zone = timeZone === "" ? "UTC" : timeZone;
  let formatter = timeOfDayFormatters.get(zone);
  if (formatter === undefined) {
    formatter = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZone: zone,
    });
    timeOfDayFormatters.set(zone, formatter);
  }
  return formatter.format(instant);
};
