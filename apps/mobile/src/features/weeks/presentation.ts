import type { PlanWeek } from "@pcobooster/client/team-away";
import type { TimeAway } from "@pcobooster/planning-center-models/blocked-times";
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { rosterConflictLabel } from "@pcobooster/planning-center-models/roster-conflicts";
import type { RosterConflict } from "@pcobooster/planning-center-models/roster-conflicts";
import type {
  WeekAssignment,
  WeekPersonCell,
  WeeksPeopleRow,
} from "@pcobooster/planning-center-models/weeks-people";

import { personStatus } from "../plan/roster";
import type { PersonStatus } from "../plan/roster";

/** What one week shows for a person: where they stand, or that they can't come. */
export type WeekMark = PersonStatus | "away" | null;

/** One missing answer matters more than another position they accepted. */
export const weekMark = (
  { assignments, declined }: WeekPersonCell,
  away?: TimeAway
): WeekMark => {
  if (assignments.length > 0) {
    return assignments.every(
      ({ person }) => personStatus(person) === "confirmed"
    )
      ? "confirmed"
      : "pending";
  }
  if (declined) {
    return "declined";
  }
  return away === undefined ? null : "away";
};

/** What is known about each week beside its roster, in week order. */
export interface PersonWeek {
  readonly week: Pick<PlanWeek, "dateKey" | "plan">;
  readonly away: TimeAway | undefined;
  readonly conflict: RosterConflict | undefined;
}

export interface WeekLine {
  readonly key: string;
  readonly planId: string;
  /** "Sun, Oct 4" */
  readonly date: string;
  readonly text: string;
  readonly status: PersonStatus | null;
  /** They are scheduled at a time they can't make. */
  readonly warning: string | null;
  /** Null for a week with nothing to open. */
  readonly assignment: WeekAssignment | null;
}

const awayLabel = (away: TimeAway): string =>
  (away.hours === null ? null : rosterConflictLabel({ away, sameTime: [] })) ??
  "Away";

/** A person's weeks in words, leaving out the ones with nothing to say. */
export const weekLines = (
  { cells }: WeeksPeopleRow,
  weeks: readonly PersonWeek[],
  timeZone: string
): WeekLine[] =>
  weeks.flatMap(({ week, away, conflict }, index): WeekLine[] => {
    const cell = cells[index];
    if (cell === undefined) {
      return [];
    }
    const planId = week.plan.id;
    const date = formatCalendarDateLabel(
      new Date(week.dateKey),
      timeZone,
      "weekdayMonthDay"
    );
    const lines = cell.assignments.map((assignment): WeekLine => {
      const { onTeam, person, position, teamName } = assignment;
      return {
        key: person.planPersonId,
        planId,
        date,
        text: onTeam ? position.name : `${position.name}, ${teamName}`,
        status: personStatus(person),
        warning: conflict === undefined ? null : rosterConflictLabel(conflict),
        assignment,
      };
    });
    const other = {
      planId,
      date,
      status: null,
      warning: null,
      assignment: null,
    };
    if (cell.declined) {
      lines.push({ ...other, key: `${planId}:declined`, text: "Declined" });
    } else if (lines.length === 0 && away !== undefined) {
      lines.push({ ...other, key: `${planId}:away`, text: awayLabel(away) });
    }
    return lines;
  });
