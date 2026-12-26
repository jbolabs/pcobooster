/** Enough to schedule a month ahead without reading more rosters than one screen shows. */
export const WEEKS_SHOWN = 6;

/** The catalog reads plans this many days ahead of today; anything later is read by the month. */
export const CATALOG_DAYS_AHEAD = 60;
export const MONTH_DAYS = 30;
const MOST_MONTHS = 12;
/** A summer off isn't the end of the plans, but two months without one is. */
const EMPTY_MONTHS_AT_END = 2;

interface DatedPlan {
  /** The org `YYYY-MM-DD` it is on. */
  readonly day: string;
}

const startOf = (
  plans: readonly DatedPlan[],
  from: string | undefined
): number =>
  from === undefined ? 0 : plans.findIndex(({ day }) => day >= from);

/** Whether another month has to be read to fill the weeks from `from`, and know what follows. */
export const needsAnotherMonth = (
  plans: readonly DatedPlan[],
  from: string | undefined,
  /** How many plans each later month read so far has. */
  months: readonly number[]
): boolean => {
  const start = startOf(plans, from);
  const isFilled = start !== -1 && plans.length > start + WEEKS_SHOWN;
  const hasEnded =
    months.length >= EMPTY_MONTHS_AT_END &&
    months.slice(-EMPTY_MONTHS_AT_END).every((count) => count === 0);
  return !isFilled && !hasEnded && months.length < MOST_MONTHS;
};

/** Where Earlier or Later goes: a day, or undefined for the next weeks from today. */
export interface WeeksStep {
  readonly from: string | undefined;
}

export interface WeeksPagePlans<Plan> {
  readonly shown: readonly Plan[];
  readonly earlier: WeeksStep | null;
  readonly later: WeeksStep | null;
}

/** The weeks from `from` on, and the ones on each side. A day past the last plan shows the last. */
export const weeksPagePlans = <Plan extends DatedPlan>(
  plans: readonly Plan[],
  from: string | undefined
): WeeksPagePlans<Plan> => {
  const found = startOf(plans, from);
  const start = found === -1 ? Math.max(0, plans.length - WEEKS_SHOWN) : found;
  const next = plans[start + WEEKS_SHOWN];
  return {
    shown: plans.slice(start, start + WEEKS_SHOWN),
    earlier:
      start === 0
        ? null
        : {
            from:
              start <= WEEKS_SHOWN
                ? undefined
                : plans[start - WEEKS_SHOWN]?.day,
          },
    later: next === undefined ? null : { from: next.day },
  };
};
