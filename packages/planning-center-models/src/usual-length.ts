/** How long an item usually runs, from what Services LIVE recorded in the last few plans. */
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { spareIdsOf } from "@pcobooster/planning-center-models/spare-items";
import type { Plan, PlanItem } from "@pcobooster/planning-center-models/types";

/** How far back to look, which is one plan window read. */
export const USUAL_LENGTH_DAYS = 30;
/** Enough services for a fair average, few enough to read when an item opens. */
const PAST_PLANS = 4;

/** The plans to read recorded lengths from: the last few before today, latest first. */
export const plansForUsualLength = (
  plans: readonly Plan[],
  todayKey: string,
  timeZone: string
): Plan[] =>
  plans
    .flatMap((plan) =>
      plan.sortDate !== undefined &&
      formatCalendarDayInTimeZone(plan.sortDate, timeZone) < todayKey
        ? [{ plan, time: plan.sortDate.getTime() }]
        : []
    )
    .toSorted((a, b) => b.time - a.time)
    .slice(0, PAST_PLANS)
    .map(({ plan }) => plan);

/** The same song, whatever it's called this week; anything else goes by its title. */
const isSameItem = (a: PlanItem, b: PlanItem): boolean => {
  if (a.song !== null || b.song !== null) {
    return a.song?.id === b.song?.id;
  }
  const title = a.title.trim().toLowerCase();
  return (
    title !== "" &&
    a.itemType === b.itemType &&
    title === b.title.trim().toLowerCase()
  );
};

const LENGTH_STEP_SECONDS = 5;

/**
 * How long an item usually runs, from the plans it was in before, to the nearest five seconds.
 * Null when LIVE never recorded it there.
 */
export const usualLength = (
  item: PlanItem,
  pastPlans: readonly (readonly PlanItem[])[]
): number | null => {
  const lengths = pastPlans.flatMap((items) =>
    items.flatMap((past) =>
      isSameItem(past, item) ? (past.liveLengths ?? []) : []
    )
  );
  if (lengths.length === 0) {
    return null;
  }
  const average =
    lengths.reduce((sum, length) => sum + length, 0) / lengths.length;
  return Math.round(average / LENGTH_STEP_SECONDS) * LENGTH_STEP_SECONDS;
};

/** A planned length this close to the usual one isn't worth a mention. */
const LENGTH_TOLERANCE_SECONDS = 15;

export const isOffUsualLength = (
  planned: number | null,
  usual: number
): boolean => Math.abs(usual - (planned ?? 0)) >= LENGTH_TOLERANCE_SECONDS;

/** A minute either way is noise over a whole service. */
const SERVICE_TOLERANCE_SECONDS = 60;

/**
 * How long the service will likely run: what its items usually take, and the planned length of
 * those never recorded. Null when that is about what's planned.
 */
export const likelyServiceLength = (
  items: readonly PlanItem[],
  pastPlans: readonly (readonly PlanItem[])[]
): number | null => {
  const spareIds = spareIdsOf(items);
  let planned = 0;
  let likely = 0;
  for (const item of items) {
    if (
      item.itemType !== "header" &&
      item.servicePosition === "during" &&
      !spareIds.has(item.id)
    ) {
      const length = Math.max(0, item.length ?? 0);
      planned += length;
      likely += usualLength(item, pastPlans) ?? length;
    }
  }
  return Math.abs(likely - planned) < SERVICE_TOLERANCE_SECONDS ? null : likely;
};
