/** The sets around today at one service type: which plans to read, and what is ahead or played. */
import {
  addCalendarDaysToDayKey,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import {
  groupSpares,
  sparesOf,
} from "@pcobooster/planning-center-models/spare-items";
import type { SpareSongs } from "@pcobooster/planning-center-models/spare-items";
import type {
  Plan,
  PlanItem,
  PlanItemSong,
} from "@pcobooster/planning-center-models/types";
import { warmUpIdOf } from "@pcobooster/planning-center-models/warm-up";

const PAST_WINDOW_DAYS = 30;
const SOON_DAYS = 14;
/** Six Sundays: a month of songs with room on either side. */
const SETS_AHEAD = 6;

export interface SetWindow {
  readonly startDay: string;
  readonly days: "14" | "30";
}

/**
 * The next two weeks, then `pastWindows` stretches of 30 days going back from yesterday.
 * `monthAfter` adds the 30 days after those two weeks, for choosing songs well ahead.
 */
export const setWindows = (
  todayKey: string,
  pastWindows: number,
  { monthAfter = false }: { monthAfter?: boolean } = {}
): SetWindow[] => [
  { startDay: todayKey, days: "14" },
  ...(monthAfter
    ? [
        {
          startDay: addCalendarDaysToDayKey(todayKey, SOON_DAYS),
          days: "30" as const,
        },
      ]
    : []),
  ...Array.from({ length: pastWindows }, (_, index) => ({
    startDay: addCalendarDaysToDayKey(
      todayKey,
      -PAST_WINDOW_DAYS * (index + 1)
    ),
    days: "30" as const,
  })),
];

export type DatedPlan = Plan & { readonly sortDate: Date };

const isDated = (plan: Plan): plan is DatedPlan => plan.sortDate !== undefined;

export interface SplitSets {
  readonly upcoming: readonly DatedPlan[];
  readonly past: readonly DatedPlan[];
}

/**
 * Plans split at today: what's coming up soonest first, then what was played latest first. A
 * plan stays in "coming up" for the whole of its own day.
 */
export const splitSets = (
  plans: readonly Plan[],
  todayKey: string,
  timeZone: string
): SplitSets => {
  const dated = plans
    .filter(isDated)
    .toSorted((a, b) => a.sortDate.getTime() - b.sortDate.getTime());
  const isPast = (plan: DatedPlan) =>
    formatCalendarDayInTimeZone(plan.sortDate, timeZone) < todayKey;
  return {
    upcoming: dated.filter((plan) => !isPast(plan)),
    past: dated.filter(isPast).toReversed(),
  };
};

/** The sets to choose songs for: the next six, or everything in two weeks when that is more. */
export const setsAhead = (
  upcoming: readonly DatedPlan[],
  todayKey: string,
  timeZone: string
): readonly DatedPlan[] => {
  const soonEnds = addCalendarDaysToDayKey(todayKey, SOON_DAYS);
  return upcoming.filter(
    ({ sortDate }, index) =>
      index < SETS_AHEAD ||
      formatCalendarDayInTimeZone(sortDate, timeZone) < soonEnds
  );
};

export interface SetSongs {
  readonly plan: DatedPlan;
  readonly items: readonly PlanItem[];
}

/** The songs of the other sets, each with the nearest day to this one that has it. */
export const songsOnOtherSets = (
  sets: readonly SetSongs[],
  plan: DatedPlan
): ReadonlyMap<string, Date> => {
  const gap = (date: Date) =>
    Math.abs(date.getTime() - plan.sortDate.getTime());
  const nearestLast = sets
    .filter((set) => set.plan.id !== plan.id)
    .toSorted((a, b) => gap(b.plan.sortDate) - gap(a.plan.sortDate));
  return new Map(
    nearestLast.flatMap((set) =>
      set.items.flatMap(({ song }): [string, Date][] =>
        song === null ? [] : [[song.id, set.plan.sortDate]]
      )
    )
  );
};

export interface SetSongList {
  readonly songs: readonly PlanItem[];
  /** Under a header such as "Backup". */
  readonly spares: readonly SpareSongs<PlanItem>[];
}

/** A set's songs in order, linked to the library or not, without the warm-up. */
export const setSongsOf = (items: readonly PlanItem[]): SetSongList => {
  const warmUpId = warmUpIdOf(items);
  const spares = sparesOf(items);
  const songs = items
    .filter(({ id, itemType }) => itemType === "song" && id !== warmUpId)
    .toSorted((a, b) => a.sequence - b.sequence);
  return {
    songs: songs.filter(({ id }) => !spares.has(id)),
    spares: groupSpares(songs, spares),
  };
};

export type SungItem = PlanItem & { readonly song: PlanItemSong };

/** The library songs a set sang, in order and once each: no warm-up, and none set aside. */
export const songsSung = (items: readonly PlanItem[]): SungItem[] => {
  const sung = new Map<string, SungItem>();
  for (const item of setSongsOf(items).songs) {
    const { song } = item;
    if (song !== null && !sung.has(song.id)) {
      sung.set(song.id, { ...item, song });
    }
  }
  return [...sung.values()];
};
