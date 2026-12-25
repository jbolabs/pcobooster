/** The songs on a person's next few services, each once, under the day they first need it. */
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { keyLabelOf } from "@pcobooster/planning-center-models/plan-overview";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

const PLANS_AHEAD = 4;

export interface ScheduledPlan {
  readonly serviceTypeId: string;
  readonly planId: string;
  readonly sortDate: Date;
}

/** The person's soonest plans, each once: two positions on a plan are two schedule entries. */
export const nextPlans = (
  entries: readonly ScheduledPlan[]
): ScheduledPlan[] => {
  const byId = new Map(entries.map((entry) => [entry.planId, entry]));
  return [...byId.values()]
    .toSorted((a, b) => a.sortDate.getTime() - b.sortDate.getTime())
    .slice(0, PLANS_AHEAD);
};

interface SongDay {
  readonly date: Date;
  /** Every key it is in that day, usually one; empty while none is chosen. */
  readonly keys: readonly string[];
}

export interface SongToLearn extends SongDay {
  /** Null for a song typed into the plan without picking one from the library. */
  readonly songId: string | null;
  readonly arrangementId: string | null;
  readonly title: string;
  /** Later days with the same song. */
  readonly again: readonly SongDay[];
}

export interface SongsToLearnDay {
  readonly dayKey: string;
  readonly date: Date;
  readonly songs: readonly SongToLearn[];
}

type PlanWithItems = Pick<ScheduledPlan, "sortDate"> & {
  readonly items: readonly PlanItem[];
};

interface FoundSong {
  readonly item: PlanItem;
  readonly days: Map<
    string,
    { readonly date: Date; readonly keys: Set<string> }
  >;
}

/** Songs by the day they are first needed, soonest first, in the order they are played. */
export const songsToLearn = (
  plans: readonly PlanWithItems[],
  orgTimeZone: string
): SongsToLearnDay[] => {
  const songs = new Map<string, FoundSong>();
  for (const { sortDate, items } of plans.toSorted(
    (a, b) => a.sortDate.getTime() - b.sortDate.getTime()
  )) {
    const dayKey = formatCalendarDayInTimeZone(sortDate, orgTimeZone);
    for (const item of items) {
      if (item.itemType !== "song") {
        continue;
      }
      const id = item.song?.id ?? `title:${item.title}`;
      const song: FoundSong = songs.get(id) ?? { item, days: new Map() };
      songs.set(id, song);
      const day = song.days.get(dayKey) ?? {
        date: sortDate,
        keys: new Set<string>(),
      };
      song.days.set(dayKey, day);
      const key = keyLabelOf(item.key);
      if (key !== null) {
        day.keys.add(key);
      }
    }
  }

  const days = new Map<string, { date: Date; songs: SongToLearn[] }>();
  for (const { item, days: songDays } of songs.values()) {
    const [first, ...later] = songDays;
    if (first === undefined) {
      continue;
    }
    const [dayKey, { date, keys }] = first;
    const day = days.get(dayKey) ?? { date, songs: [] };
    days.set(dayKey, day);
    day.songs.push({
      songId: item.song?.id ?? null,
      arrangementId: item.arrangement?.id ?? null,
      title: item.title,
      date,
      keys: [...keys],
      again: later.map(([, next]) => ({
        date: next.date,
        keys: [...next.keys],
      })),
    });
  }
  return [...days].map(([dayKey, day]) => ({ dayKey, ...day }));
};

const keysLabel = (keys: readonly string[]): string => keys.join(" and ");

/** "Also Jan 4, Jan 11", or with each day's key once any differs: "Also Jan 4 in A". */
export const songAgainNote = (
  { keys, again }: SongToLearn,
  formatDay: (date: Date) => string
): string | null => {
  if (again.length === 0) {
    return null;
  }
  const usual = keysLabel(keys);
  const changes = again.some(
    (day) => day.keys.length > 0 && keysLabel(day.keys) !== usual
  );
  const days = again.map((day) =>
    changes && day.keys.length > 0
      ? `${formatDay(day.date)} in ${keysLabel(day.keys)}`
      : formatDay(day.date)
  );
  return `Also ${days.join(", ")}`;
};

/** Whether the church played it before today; its history also holds the plans ahead. */
export const wasPlayedBefore = (
  history: readonly { readonly sortDate: Date }[],
  todayKey: string,
  orgTimeZone: string
): boolean =>
  history.some(
    ({ sortDate }) =>
      formatCalendarDayInTimeZone(sortDate, orgTimeZone) < todayKey
  );
