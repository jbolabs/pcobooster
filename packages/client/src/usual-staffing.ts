import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { setWindows } from "@pcobooster/planning-center-models/recent-sets";
import type { SetWindow } from "@pcobooster/planning-center-models/recent-sets";
import type {
  Plan,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { plansForUsualLength } from "@pcobooster/planning-center-models/usual-length";
import { usualStaffing } from "@pcobooster/planning-center-models/usual-staffing";
import type { UsualPosition } from "@pcobooster/planning-center-models/usual-staffing";

/** What is usual changes with the weeks, not the hours. */
export const USUAL_STAFFING_STALE_TIME_MS = 12 * 60 * 60 * 1000;
/** A past roster hardly changes, so one another screen read lately will do. */
export const PAST_ROSTER_STALE_TIME_MS = 60 * 60 * 1000;
/** About two months of plans. */
const PAST_WINDOWS = 2;

/** Each app's own cached reads of one service type. */
export interface UsualStaffingReads {
  readonly windows: (windows: readonly SetWindow[]) => Promise<Plan[][]>;
  readonly rosters: (plans: readonly Plan[]) => Promise<TeamPositionGroup[][]>;
}

/**
 * What a service type's last few plans had on each position; null when they say too little. The
 * rosters are few and read together, so the open counts that wait for them settle soon.
 */
export const readUsualStaffing = async (
  { now, orgTimeZone }: { readonly now: Date; readonly orgTimeZone: string },
  reads: UsualStaffingReads
): Promise<UsualPosition[] | null> => {
  const todayKey = formatCalendarDayInTimeZone(now, orgTimeZone);
  const [, ...past] = setWindows(todayKey, PAST_WINDOWS);
  const plans = await reads.windows(past);
  return usualStaffing(
    await reads.rosters(
      plansForUsualLength(plans.flat(), todayKey, orgTimeZone)
    )
  );
};
