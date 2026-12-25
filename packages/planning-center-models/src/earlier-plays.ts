/** When each of a plan's songs was last sung before it, from the songs' own histories. */
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";

export interface SongPlays {
  /** The past year's plans and those ahead, in any service type, newest first. */
  readonly entries: readonly { readonly sortDate: Date }[];
  /** There were more than these. */
  readonly truncated: boolean;
  /** The last time before that year, when it has none of its own. */
  readonly lastBefore: Date | null;
}

/**
 * By song id: the last time any service sang it before the plan's day, or null when none
 * ever did. A song whose history isn't known is left out.
 */
export type EarlierPlays = ReadonlyMap<string, Date | null>;

export const earlierPlaysOf = (
  histories: ReadonlyMap<string, SongPlays>,
  planDate: Date,
  timeZone: string
): EarlierPlays => {
  const dayOf = (date: Date) => formatCalendarDayInTimeZone(date, timeZone);
  const planDay = dayOf(planDate);
  const earlier = new Map<string, Date | null>();
  for (const [songId, { entries, truncated, lastBefore }] of histories) {
    const last =
      entries.find(({ sortDate }) => dayOf(sortDate) < planDay)?.sortDate ??
      lastBefore;
    if (last !== null || !truncated) {
      earlier.set(songId, last);
    }
  }
  return earlier;
};
