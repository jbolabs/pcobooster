import { blockedTimesWindow } from "@pcobooster/planning-center-models/blocked-times";
import type { BlockedTime } from "@pcobooster/planning-center-models/blocked-times";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  findRosterConflicts,
  scheduledPersonIds,
} from "@pcobooster/planning-center-models/roster-conflicts";
import type {
  OtherPlanRoster,
  RosterConflict,
} from "@pcobooster/planning-center-models/roster-conflicts";
import { parsePlanDate } from "@pcobooster/planning-center-models/service-plans";
import type {
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";

import { useProductClient } from "../../app-shell/queries";
import { useVisibleQuery } from "../../app-shell/visible-queries";
import { useClock, useOrgTimeZone } from "../../lib/environment";
import { rosterAccess } from "./access";
import { planReads } from "./reads";
import type { PlanIds } from "./reads";
import { rosterBlockouts, sameTimePlans } from "./roster-conflicts";

const NO_GROUPS: TeamPositionGroup[] = [];
const NO_TIMES: PlanTime[] = [];
/** Never read: nothing is asked without the plan's date. */
const NO_DATE = new Date(0);
const NO_PLANS: OtherPlanRoster[] = [];
const NOBODY_BLOCKED: ReadonlyMap<string, readonly BlockedTime[]> = new Map();

/** People on an upcoming plan who are away or on another plan then, for those who schedule it. */
export const useRosterConflicts = (
  ids: PlanIds,
  groups: readonly TeamPositionGroup[] = NO_GROUPS
): ReadonlyMap<string, RosterConflict> => {
  const context = useProductClient();
  const cache = useQueryClient();
  const orgTimeZone = useOrgTimeZone();
  const clock = useClock();
  const access = useVisibleQuery(planReads.access(context));
  const plan = useVisibleQuery(planReads.plan(context, ids));
  const planDate = useMemo(
    () => parsePlanDate(plan.data?.sortDate),
    [plan.data?.sortDate]
  );
  const wanted =
    planDate !== null &&
    formatCalendarDayInTimeZone(planDate, orgTimeZone) >=
      formatCalendarDayInTimeZone(clock.now(), orgTimeZone) &&
    access.data !== undefined &&
    rosterAccess(access.data, ids.serviceTypeId, false).canSchedule;
  const { data: times } = useVisibleQuery({
    ...planReads.times(context, ids),
    enabled: wanted,
  });
  const personIds = useMemo(() => scheduledPersonIds(groups), [groups]);
  const window = useMemo(
    () =>
      planDate === null || times === undefined
        ? null
        : blockedTimesWindow([{ planDate, times }]),
    [planDate, times]
  );
  const { data: blocked = NOBODY_BLOCKED } = useVisibleQuery({
    ...rosterBlockouts(context, cache, {
      planId: ids.planId,
      personIds,
      window,
    }),
    enabled: wanted && window !== null && personIds.length > 0,
    // Someone added or removed leaves what is known about everyone else.
    placeholderData: (previous, query) =>
      query?.queryKey[2] === ids.planId ? previous : undefined,
  });
  const { data: otherPlans = NO_PLANS } = useVisibleQuery({
    ...sameTimePlans(context, cache, {
      planId: ids.planId,
      planDate: planDate ?? NO_DATE,
      times: times ?? NO_TIMES,
      orgTimeZone,
    }),
    enabled: wanted && times !== undefined && personIds.length > 0,
  });
  return useMemo(
    () =>
      planDate === null || !wanted
        ? new Map<string, RosterConflict>()
        : findRosterConflicts(
            { groups, times: times ?? NO_TIMES, planDate, orgTimeZone },
            { blockedByPersonId: blocked, otherPlans }
          ),
    [blocked, groups, orgTimeZone, otherPlans, planDate, times, wanted]
  );
};
