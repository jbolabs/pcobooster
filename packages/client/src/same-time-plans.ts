import { inTurn, orNoAccess } from "@pcobooster/client/quiet-reads";
import { serviceDays } from "@pcobooster/planning-center-models/blocked-times";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { sharesServiceStart } from "@pcobooster/planning-center-models/roster-conflicts";
import type { OtherPlanRoster } from "@pcobooster/planning-center-models/roster-conflicts";
import { parsePlanDate } from "@pcobooster/planning-center-models/service-plans";
import type {
  Plan,
  PlanTime,
  ServiceType,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

interface PlanToCheck {
  readonly planId: string;
  readonly planDate: Date;
  readonly times: readonly PlanTime[];
  readonly orgTimeZone: string;
}

/** Each app's own cached reads. */
export interface SameTimePlanReads {
  readonly serviceTypes: () => Promise<readonly ServiceType[]>;
  readonly plans: (serviceTypeId: string) => Promise<readonly Plan[]>;
  readonly times: (
    serviceTypeId: string,
    planId: string
  ) => Promise<readonly PlanTime[]>;
  readonly groups: (
    serviceTypeId: string,
    plan: Plan
  ) => Promise<readonly TeamPositionGroup[]>;
}

/**
 * Rosters of the plans with a service starting when one of this plan's does. Lists cost a
 * request per service type and are usually cached; only plans on the same day are asked for
 * their times, and only those sharing a start for their roster.
 */
export const readSameTimePlans = async (
  { planId, planDate, times, orgTimeZone }: PlanToCheck,
  reads: SameTimePlanReads
): Promise<OtherPlanRoster[]> => {
  const days = serviceDays(times, planDate, orgTimeZone);
  const isSameDay = ({ id, sortDate }: Plan) => {
    const date = parsePlanDate(sortDate);
    return (
      id !== planId &&
      date !== null &&
      days.has(formatCalendarDayInTimeZone(date, orgTimeZone))
    );
  };
  const readPlan = async (
    serviceType: ServiceType,
    plan: Plan
  ): Promise<OtherPlanRoster[]> => {
    const otherTimes = await reads.times(serviceType.id, plan.id);
    if (!sharesServiceStart(times, otherTimes)) {
      return [];
    }
    const groups = await reads.groups(serviceType.id, plan);
    return [{ serviceTypeName: serviceType.name, times: otherTimes, groups }];
  };
  const rosters = await inTurn(
    await reads.serviceTypes(),
    async (serviceType) => {
      const plans = await orNoAccess(reads.plans(serviceType.id));
      const read = await inTurn(
        (plans ?? []).filter(isSameDay),
        async (plan) => (await orNoAccess(readPlan(serviceType, plan))) ?? []
      );
      return read.flat();
    }
  );
  return rosters.flat();
};
