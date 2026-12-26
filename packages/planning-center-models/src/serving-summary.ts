import { formatCalendarDateLabel } from "./calendar";

const DAYS_PER_WEEK = 7;
const WEEKS_PER_MONTH = 4;

/** The parts of a serving rhythm these sentences read; days are org `YYYY-MM-DD`. */
interface ServingDates {
  readonly lastServedOn: string | null;
  readonly nextServingOn: string | null;
  readonly typicalGapDays: number | null;
  readonly nextPendingOn: string | null;
}

const monthDay = (dayKey: string): string =>
  // UTC noon on the org day: a civil-date carrier, so it is read in UTC.
  formatCalendarDateLabel(new Date(`${dayKey}T12:00:00Z`), "UTC", "monthDay");

/** "every week", "every 3 weeks", "about monthly" for a typical gap in days. */
export const describeCadence = (typicalGapDays: number): string => {
  const weeks = Math.max(1, Math.round(typicalGapDays / DAYS_PER_WEEK));
  if (weeks === 1) {
    return "every week";
  }
  if (weeks === WEEKS_PER_MONTH) {
    return "about monthly";
  }
  return `every ${weeks} weeks`;
};

/** "Last Jul 12", "Usually every 2 weeks": what stands behind the days someone served. */
export const describeLastServed = ({
  lastServedOn,
  typicalGapDays,
}: ServingDates): string[] => [
  lastServedOn === null ? "Not in 6 months" : `Last ${monthDay(lastServedOn)}`,
  ...(typicalGapDays === null
    ? []
    : [`Usually ${describeCadence(typicalGapDays)}`]),
];

/**
 * "Next Jul 26, pending", or "Next Jul 26" and "Aug 9 pending" when a later day is the unanswered
 * one: what stands behind the days someone is scheduled.
 */
export const describeNextServing = ({
  nextServingOn,
  nextPendingOn,
}: ServingDates): string[] => {
  if (nextServingOn !== null && nextServingOn === nextPendingOn) {
    return [`Next ${monthDay(nextServingOn)}, pending`];
  }
  return [
    ...(nextServingOn === null ? [] : [`Next ${monthDay(nextServingOn)}`]),
    ...(nextPendingOn === null ? [] : [`${monthDay(nextPendingOn)} pending`]),
  ];
};
