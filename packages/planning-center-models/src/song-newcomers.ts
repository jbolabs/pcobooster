/** Which songs on a plan are new to the people who play and sing them. */
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { isDeclinedAssignmentStatus } from "@pcobooster/planning-center-models/candidate-frequency";
import type { SongPlays } from "@pcobooster/planning-center-models/earlier-plays";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import { playsMusic } from "@pcobooster/planning-center-models/musicians";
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
  /** The people who weren't on a plan with the song in the past year. */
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

/** The plans that sang it before the day; null when that can't be told for sure. */
const plansBefore = (
  past: SongPast | undefined,
  dayKey: string,
  orgTimeZone: string
): ReadonlySet<string> | null => {
  if (past === undefined || past.truncated) {
    return null;
  }
  const planIds = new Set<string>();
  for (const { planId, sortDate } of past.entries) {
    if (formatCalendarDayInTimeZone(sortDate, orgTimeZone) < dayKey) {
      if (planId === null) {
        return null;
      }
      planIds.add(planId);
    }
  }
  return planIds;
};

/**
 * By item id, the songs that some of their players and singers haven't been on a plan with in
 * the past year. Being on the plan is all Planning Center knows: it doesn't prove that someone
 * played. A song is left out when nobody is new to it, when the church didn't sing it in the
 * past year, or when its past or anyone's can't be read in full.
 */
export const songNewcomers = (
  {
    items,
    times,
    musicians,
  }: {
    readonly items: readonly PlanItem[];
    readonly times: readonly PlanTime[];
    readonly musicians: readonly Musician[];
  },
  histories: ReadonlyMap<string, SongPast>,
  pastPlans: ReadonlyMap<string, readonly { readonly planId: string }[]>,
  /** Today in the congregation's calendar: plans still ahead prove nothing yet. */
  todayKey: string,
  orgTimeZone: string
): ReadonlyMap<string, SongNewcomers> => {
  const spares = sparesOf(items);
  const own = musicians.map((musician) => {
    const plans = pastPlans.get(musician.personId);
    return {
      musician,
      needs: new Set(itemsToLearn(musician, items, times).map(({ id }) => id)),
      planIds:
        plans === undefined ? null : new Set(plans.map(({ planId }) => planId)),
    };
  });
  const newcomers = new Map<string, SongNewcomers>();
  for (const { id, itemType, song } of items) {
    if (itemType !== "song" || song === null || spares.has(id)) {
      continue;
    }
    const sungOn = plansBefore(histories.get(song.id), todayKey, orgTimeZone);
    const players = own.filter(({ needs }) => needs.has(id));
    if (
      sungOn === null ||
      sungOn.size === 0 ||
      players.some(({ planIds }) => planIds === null)
    ) {
      continue;
    }
    const people = players.flatMap(({ musician, planIds }) =>
      [...sungOn].some((planId) => planIds?.has(planId) === true)
        ? []
        : [musician]
    );
    if (people.length > 0) {
      newcomers.set(id, { people, total: players.length });
    }
  }
  return newcomers;
};
