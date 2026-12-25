import {
  addCalendarDaysToDayKey,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";

/** The day a search names, before knowing which plans there are. */
type NamedDay =
  | { readonly kind: "date"; readonly month: number; readonly day: number }
  | { readonly kind: "weekday"; readonly weekday: number }
  | { readonly kind: "fromToday"; readonly days: number };

export interface PlanDaySearch {
  readonly day: NamedDay;
  /** The rest of the search: "goodness" in "add goodness to jan 10". */
  readonly rest: string;
}

const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
] as const;

const WEEKDAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;

const SHORTEST_NAME = 3;
/** "sun jan 10". */
const LONGEST_DAY = 3;
const NUMERIC_DATE = /^(?<month>\d{1,2})\/(?<day>\d{1,2})$/u;
const DAY_OF_MONTH = /^(?<day>\d{1,2})(?:st|nd|rd|th)?$/u;
const JOINING_WORDS: ReadonlySet<string> = new Set(["to", "on", "for", "this"]);

/** Its place in the list by its first letters, such as "sep" or "sund"; -1 when it isn't there. */
const namedBy = (names: readonly string[], word: string): number =>
  word.length < SHORTEST_NAME
    ? -1
    : names.findIndex((name) => name.startsWith(word));

const dateOf = (month: number, day: number): NamedDay | null =>
  month >= 1 && month <= 12 && day >= 1 && day <= 31
    ? { kind: "date", month, day }
    : null;

const monthAndDay = (monthWord: string, dayWord: string): NamedDay | null =>
  dateOf(
    namedBy(MONTHS, monthWord) + 1,
    Number(DAY_OF_MONTH.exec(dayWord)?.groups?.day ?? 0)
  );

const oneWordDay = (word: string): NamedDay | null => {
  if (word === "today" || word === "tomorrow") {
    return { kind: "fromToday", days: word === "today" ? 0 : 1 };
  }
  const numeric = NUMERIC_DATE.exec(word)?.groups;
  if (numeric !== undefined) {
    return dateOf(Number(numeric.month), Number(numeric.day));
  }
  const weekday = namedBy(WEEKDAYS, word);
  return weekday === -1 ? null : { kind: "weekday", weekday };
};

const dayNamedBy = (words: readonly string[]): NamedDay | null => {
  const [first, second] = words;
  if (first === undefined) {
    return null;
  }
  if (second === undefined) {
    return oneWordDay(first);
  }
  // "sun jan 10": the date alone says which Sunday.
  if (namedBy(WEEKDAYS, first) !== -1) {
    const date = dayNamedBy(words.slice(1));
    return date?.kind === "date" ? date : null;
  }
  return words.length === 2
    ? (monthAndDay(first, second) ?? monthAndDay(second, first))
    : null;
};

const restOf = (words: readonly string[]): string => {
  const said = words[0] === "add" ? words.slice(1) : [...words];
  while (JOINING_WORDS.has(said.at(-1) ?? "")) {
    said.pop();
  }
  return said.join(" ");
};

/**
 * Splits a search that starts or ends with a day into the day and what is wanted on it. Null when
 * it names no day, or nothing besides one.
 */
export const planDaySearch = (query: string): PlanDaySearch | null => {
  const words = query
    .toLowerCase()
    .split(/[\s,]+/u)
    .filter((word) => word !== "");
  // The longest reading first, so "sun jan 10" isn't "jan 10" after something called "sun".
  for (let length = LONGEST_DAY; length > 0; length -= 1) {
    for (const [dayWords, otherWords] of [
      [words.slice(-length), words.slice(0, -length)],
      [words.slice(0, length), words.slice(length)],
    ]) {
      const day = dayNamedBy(dayWords);
      const rest = restOf(otherWords);
      if (day !== null && rest !== "") {
        return { day, rest };
      }
    }
  }
  return null;
};

const isNamedDay = (day: NamedDay, dayKey: string, todayKey: string) => {
  if (day.kind === "fromToday") {
    return dayKey === addCalendarDaysToDayKey(todayKey, day.days);
  }
  const [year, month, date] = dayKey.split("-").map(Number);
  return day.kind === "date"
    ? month === day.month && date === day.day
    : new Date(Date.UTC(year, month - 1, date)).getUTCDay() === day.weekday;
};

/** The plans on the next such day that has any, from plans listed soonest first. */
export const plansOnDay = (
  upcoming: readonly ServicePlanRow[],
  day: NamedDay,
  orgTimeZone: string,
  now: Date
): ServicePlanRow[] => {
  const todayKey = formatCalendarDayInTimeZone(now, orgTimeZone);
  const keyOf = ({ sortDate }: ServicePlanRow) =>
    formatCalendarDayInTimeZone(sortDate, orgTimeZone);
  const first = upcoming.find((plan) => isNamedDay(day, keyOf(plan), todayKey));
  return first === undefined
    ? []
    : upcoming.filter((plan) => keyOf(plan) === keyOf(first));
};
