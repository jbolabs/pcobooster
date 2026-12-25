/** Which songs on a plan are new to the people who play and sing them. */
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { isDeclinedAssignmentStatus } from "@pcobooster/planning-center-models/candidate-frequency";
import type { SongPlays } from "@pcobooster/planning-center-models/earlier-plays";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import { playsMusic } from "@pcobooster/planning-center-models/musicians";
import { lastPlayedBy } from "@pcobooster/planning-center-models/past-songs";
import type { PastOrderOf } from "@pcobooster/planning-center-models/past-songs";
import { mayLeadSongs } from "@pcobooster/planning-center-models/plan-leaders";
import { servicePartsOf } from "@pcobooster/planning-center-models/service-parts";
import { itemsToLearn } from "@pcobooster/planning-center-models/songs-to-learn";
import { sparesOf } from "@pcobooster/planning-center-models/spare-items";
import type {
  PlanItem,
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

export interface Musician {
  readonly personId: string;
  readonly name: string;
  /** Every part they have on the plan, such as "Keys". */
  readonly positions: readonly string[];
  /** When the services they are on start; empty when Planning Center doesn't say. */
  readonly serviceTimes: readonly Date[];
}

/** The people who play or sing on the plan, each once. Nobody who declined. */
export const musiciansOf = (
  groups: readonly TeamPositionGroup[],
  times: readonly PlanTime[]
): Musician[] => {
  const services = new Map(
    times.flatMap(({ id, timeType, startsAt }) =>
      timeType === "service" ? [[id, startsAt] as const] : []
    )
  );
  const found = new Map<string, Musician>();
  for (const { teamName, positions } of groups) {
    for (const { name: position, filledPeople = [] } of positions) {
      if (!playsMusic(position, teamName)) {
        continue;
      }
      for (const person of filledPeople) {
        const { personId, name, rawStatus, serviceTimeIds = [] } = person;
        if (
          !isNonEmptyString(personId) ||
          isDeclinedAssignmentStatus(rawStatus)
        ) {
          continue;
        }
        const known = found.get(personId);
        const own = serviceTimeIds.flatMap((id) => services.get(id) ?? []);
        // One position without times may be at any service, so then none can be left out.
        const knowsTimes =
          own.length > 0 &&
          (known === undefined || known.serviceTimes.length > 0);
        found.set(personId, {
          personId,
          name,
          positions: [...new Set([...(known?.positions ?? []), position])],
          serviceTimes: knowsTimes
            ? [...(known?.serviceTimes ?? []), ...own]
            : [],
        });
      }
    }
  }
  return [...found.values()];
};

export interface SongNewcomers {
  /** The people who weren't down to play, sing or lead it in the past year. */
  readonly people: readonly Musician[];
  /** How many play or sing it on this plan. */
  readonly total: number;
}

export interface SongPast extends Pick<SongPlays, "truncated"> {
  readonly entries: readonly {
    readonly planId: string | null;
    readonly sortDate: Date;
  }[];
}

/** The plans that list it before the day, and when; null when that can't be told for sure. */
export const plansBefore = (
  past: SongPast | undefined,
  dayKey: string,
  orgTimeZone: string
): ReadonlyMap<string, Date> | null => {
  if (past === undefined || past.truncated) {
    return null;
  }
  const plans = new Map<string, Date>();
  for (const { planId, sortDate } of past.entries) {
    if (formatCalendarDayInTimeZone(sortDate, orgTimeZone) < dayKey) {
      if (planId === null) {
        return null;
      }
      plans.set(planId, sortDate);
    }
  }
  return plans;
};

export interface PastSeat {
  readonly planId: string;
  readonly teamName: string;
  readonly positionName: string;
}

/** Whether they played, sang or led there: running a camera that day teaches nobody the songs. */
export const learnedSongs = ({ positionName, teamName }: PastSeat): boolean =>
  playsMusic(positionName, teamName) || mayLeadSongs(positionName, teamName);

/** What the players did in the past year. */
export interface PlayersPast {
  /** By person id. */
  readonly plans: ReadonlyMap<string, readonly PastSeat[]>;
  readonly orderOf: PastOrderOf;
}

/**
 * Who of the players wasn't down to play, sing or lead the song at their own service in the past
 * year. Null when nobody is new to it, when the church didn't sing it in that year, or when its
 * past or anyone's can't be told in full. Being down for it is all Planning Center knows: it
 * doesn't prove that someone played.
 */
export const newcomersTo = (
  songId: string,
  histories: ReadonlyMap<string, SongPast>,
  players: readonly Musician[],
  { plans, orderOf }: PlayersPast,
  /** Today in the congregation's calendar: plans still ahead prove nothing yet. */
  todayKey: string,
  orgTimeZone: string
): SongNewcomers | null => {
  const listedOn = plansBefore(histories.get(songId), todayKey, orgTimeZone);
  if (
    listedOn === null ||
    listedOn.size === 0 ||
    players.some(({ personId }) => !plans.has(personId))
  ) {
    return null;
  }
  const plays = [...listedOn].map(([planId, sortDate]) => ({
    planId,
    sortDate,
  }));
  // Everyone is looked up before giving up, so all the orders to read are asked for at once.
  const lasts = players.map((musician) => ({
    musician,
    last: lastPlayedBy(
      songId,
      plays,
      (plans.get(musician.personId) ?? []).filter(learnedSongs),
      orderOf
    ),
  }));
  if (lasts.some(({ last }) => last === null)) {
    return null;
  }
  const people = lasts.flatMap(({ musician, last }) =>
    last?.play === null ? [musician] : []
  );
  return people.length === 0 ? null : { people, total: players.length };
};

interface PlanWithPlayers {
  readonly items: readonly PlanItem[];
  readonly times: readonly PlanTime[];
  readonly musicians: readonly Musician[];
}

/** Who would play a song put after that item: its service's own people, or everyone's. */
export const playersAfter = (
  { items, times, musicians }: PlanWithPlayers,
  afterItemId: string | null
): readonly Musician[] => {
  const service = servicePartsOf(items, times)?.find((part) =>
    part.items.some(({ id }) => id === afterItemId)
  );
  if (service === undefined) {
    return musicians;
  }
  const itemIds = new Set(service.items.map(({ id }) => id));
  return musicians.filter((musician) =>
    itemsToLearn(musician, items, times).some(({ id }) => itemIds.has(id))
  );
};

export interface PlanNewcomers {
  /** By item id, the songs some of their own service's players are new to. */
  readonly bySong: ReadonlyMap<string, SongNewcomers>;
  /** Who is new to every song they are on for. Songs new only to them aren't in `bySong`. */
  readonly toEverySong: readonly Musician[];
}

/** With fewer songs than this, a mark on each is still short. */
const FEWEST_SONGS = 3;

/** Who of a plan's players is new to which of its songs, said once where that is all of them. */
export const songNewcomers = (
  { items, times, musicians }: PlanWithPlayers,
  histories: ReadonlyMap<string, SongPast>,
  past: PlayersPast,
  todayKey: string,
  orgTimeZone: string
): PlanNewcomers => {
  const spares = sparesOf(items);
  const needs = musicians.map((musician) => ({
    musician,
    itemIds: new Set(itemsToLearn(musician, items, times).map(({ id }) => id)),
  }));
  const sungItems = items.filter(
    ({ id, itemType, song }) =>
      itemType === "song" && song !== null && !spares.has(id)
  );
  const bySong = new Map(
    sungItems.flatMap(({ id, song }): [string, SongNewcomers][] => {
      if (song === null) {
        return [];
      }
      const found = newcomersTo(
        song.id,
        histories,
        needs.flatMap(({ musician, itemIds }) =>
          itemIds.has(id) ? [musician] : []
        ),
        past,
        todayKey,
        orgTimeZone
      );
      return found === null ? [] : [[id, found]];
    })
  );
  /** A song nobody sang in the past year is new to everyone, and has no mark to say so. */
  const isUnsung = ({ song }: PlanItem): boolean =>
    song !== null &&
    plansBefore(histories.get(song.id), todayKey, orgTimeZone)?.size === 0;
  const toEverySong = needs.flatMap(({ musician, itemIds }) => {
    const own = sungItems.filter(({ id }) => itemIds.has(id));
    const isNewToAll = own.every(
      (item) =>
        isUnsung(item) ||
        bySong
          .get(item.id)
          ?.people.some(({ personId }) => personId === musician.personId) ===
          true
    );
    const marked = own.filter(({ id }) => bySong.has(id));
    return new Set(marked.map(({ song }) => song?.id)).size >= FEWEST_SONGS &&
      isNewToAll
      ? [musician]
      : [];
  });
  const saidOnce = new Set(toEverySong.map(({ personId }) => personId));
  return {
    bySong: new Map(
      [...bySong].filter(([, { people }]) =>
        people.some(({ personId }) => !saidOnce.has(personId))
      )
    ),
    toEverySong,
  };
};

/** "1 person is new to every song". */
export const newToEverySongLabel = (count: number): string =>
  `${count === 1 ? "1 person is" : `${count} people are`} new to every song`;
