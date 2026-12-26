/** Putting one plan's time on another plan of the same service, the same days before or after it. */
import {
  addCalendarDaysToDayKey,
  formatWallTimeInTimeZone,
  orgCalendarDaysRefMinusItem,
  zonedWallTimeToUtcIso,
} from "@pcobooster/planning-center-models/calendar";
import { normalizeSearchText } from "@pcobooster/planning-center-models/search-text";
import type { PlanTime } from "@pcobooster/planning-center-models/types";

/** What putting the time on another plan would do there. */
export type RepeatedTime =
  | { readonly kind: "same"; readonly time: PlanTime }
  | {
      readonly kind: "change";
      /** The plan's own time, as it is now. */
      readonly time: PlanTime;
      readonly startsAt: Date;
      readonly endsAt: Date | null;
    }
  | {
      readonly kind: "add";
      readonly startsAt: Date;
      readonly endsAt: Date | null;
    }
  /** The plan has more such times than this one, so which to change is anyone's guess. */
  | { readonly kind: "unclear" };

interface DatedTimes {
  readonly sortDate: Date;
  readonly times: readonly PlanTime[];
}

const isAlike = (a: PlanTime, b: PlanTime): boolean =>
  a.timeType === b.timeType &&
  normalizeSearchText(a.name) === normalizeSearchText(b.name);

const isAt = (time: PlanTime, startsAt: Date, endsAt: Date | null): boolean =>
  time.startsAt.getTime() === startsAt.getTime() &&
  time.endsAt?.getTime() === endsAt?.getTime();

/** `source` as it would be on the plan `to`: at the same hour, whatever daylight saving does. */
export const repeatPlanTime = (
  source: PlanTime,
  from: DatedTimes,
  to: DatedTimes,
  timeZone: string
): RepeatedTime => {
  const dayOf = (instant: Date) =>
    formatWallTimeInTimeZone(instant, timeZone).dateKey;
  const daysApart = orgCalendarDaysRefMinusItem(
    dayOf(from.sortDate),
    dayOf(to.sortDate)
  );
  const moved = (instant: Date): Date => {
    const { dateKey, timeValue } = formatWallTimeInTimeZone(instant, timeZone);
    return new Date(
      zonedWallTimeToUtcIso(
        addCalendarDaysToDayKey(dateKey, daysApart),
        timeValue,
        timeZone
      )
    );
  };
  const startsAt = moved(source.startsAt);
  const endsAt = source.endsAt === null ? null : moved(source.endsAt);
  const alikeOn = ({ times }: DatedTimes) =>
    times
      .filter((time) => isAlike(time, source))
      .toSorted((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const here = alikeOn(from);
  const there = alikeOn(to);
  const same = there.find((time) => isAt(time, startsAt, endsAt));
  if (same !== undefined) {
    return { kind: "same", time: same };
  }
  if (there.length < here.length) {
    return { kind: "add", startsAt, endsAt };
  }
  // The first of two rehearsals here is the first of two there.
  const time = there[here.findIndex(({ id }) => id === source.id)];
  return there.length > here.length || time === undefined
    ? { kind: "unclear" }
    : { kind: "change", time, startsAt, endsAt };
};
