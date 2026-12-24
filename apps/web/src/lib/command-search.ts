import {
  formatCalendarDateLabel,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import {
  formatPlanDate,
  formatPlanMonthHeading,
  formatPlanRelativeDay,
} from "@pcobooster/planning-center-models/service-plans";
import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";

/** What a palette search reads from one result. */
export interface CommandSearchText {
  /** The name shown, which ranks highest. */
  readonly label: string;
  /** Other words that find it, such as a plan's date or a person's teams. */
  readonly keywords?: string;
}

const LABEL_STARTS_WITH_QUERY = 3;
const LABEL_HAS_EVERY_WORD = 2;
const KEYWORDS_NEEDED = 1;

/** Lowercase words without accents or punctuation; "01/03" reads as "1 3". */
const wordsOf = (value: string): string[] =>
  value
    .normalize("NFKD")
    .replaceAll(/\p{M}+/gu, "")
    .replaceAll(/['’]/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== "")
    .map((word) => word.replace(/^0+(?=\d)/u, ""));

const startsOneOf = (words: readonly string[]) => (word: string) =>
  words.some((candidate) => candidate.startsWith(word));

/**
 * How well a result matches; 0 is no match. Each typed word has to start one of the result's
 * words, so "sun oct" finds an October Sunday and "an" doesn't find every "Joanna".
 */
export const scoreCommand = (
  { label, keywords = "" }: CommandSearchText,
  query: string
): number => {
  const typed = wordsOf(query);
  if (typed.length === 0) {
    return 0;
  }
  const labelWords = wordsOf(label);
  if (labelWords.join(" ").startsWith(typed.join(" "))) {
    return LABEL_STARTS_WITH_QUERY;
  }
  if (typed.every(startsOneOf(labelWords))) {
    return LABEL_HAS_EVERY_WORD;
  }
  return typed.every(startsOneOf([...labelWords, ...wordsOf(keywords)]))
    ? KEYWORDS_NEEDED
    : 0;
};

export interface RankedCommand<Item> {
  readonly item: Item;
  readonly score: number;
}

/** The best matches first; equal matches keep their given order. */
export const rankCommands = <Item>(
  items: readonly Item[],
  textOf: (item: Item) => CommandSearchText,
  query: string,
  limit: number
): RankedCommand<Item>[] =>
  items
    .flatMap((item) => {
      const score = scoreCommand(textOf(item), query);
      return score > 0 ? [{ item, score }] : [];
    })
    .toSorted((a, b) => b.score - a.score)
    .slice(0, limit);

const longWeekdays: ReadonlyMap<string, string> = new Map([
  ["Sun", "Sunday"],
  ["Mon", "Monday"],
  ["Tue", "Tuesday"],
  ["Wed", "Wednesday"],
  ["Thu", "Thursday"],
  ["Fri", "Friday"],
  ["Sat", "Saturday"],
]);

/** A plan by its service, title, series, or date: "Dec 27", "12/27", "sunday", "tomorrow". */
export const planSearchText = (
  row: ServicePlanRow,
  orgTimeZone: string,
  now: Date
): CommandSearchText => ({
  label: row.serviceTypeName,
  keywords: [
    row.planTitle,
    row.seriesTitle ?? "",
    formatPlanDate(row.sortDate, orgTimeZone),
    formatPlanMonthHeading(row.sortDate, orgTimeZone),
    longWeekdays.get(
      formatCalendarDateLabel(row.sortDate, orgTimeZone, "weekday")
    ) ?? "",
    formatCalendarDayInTimeZone(row.sortDate, orgTimeZone),
    formatPlanRelativeDay(row.sortDate, now, orgTimeZone) ?? "",
  ].join(" "),
});

/** Upcoming plans soonest first (today's included), then past ones, latest first. */
export const orderPlansFromToday = (
  rows: readonly ServicePlanRow[],
  orgTimeZone: string,
  now: Date
) => {
  const today = formatCalendarDayInTimeZone(now, orgTimeZone);
  const upcoming: ServicePlanRow[] = [];
  const past: ServicePlanRow[] = [];
  for (const row of rows) {
    if (formatCalendarDayInTimeZone(row.sortDate, orgTimeZone) >= today) {
      upcoming.push(row);
    } else {
      past.push(row);
    }
  }
  return { upcoming, past: past.toReversed() };
};
