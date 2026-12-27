import { speculativeQuery } from "@pcobooster/client/query";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { foldUsuallyOpen } from "@pcobooster/planning-center-models/usual-staffing";
import type { UsualPosition } from "@pcobooster/planning-center-models/usual-staffing";
import {
  staffingNeed,
  weekPlans,
} from "@pcobooster/planning-center-models/week-staffing";
import type { StaffingNeed } from "@pcobooster/planning-center-models/week-staffing";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useSyncExternalStore } from "react";

import { useIsOnline } from "../../app-shell/connection";
import { sharedReads, useProductClient } from "../../app-shell/queries";
import {
  useVisibleQuery,
  useVisibleReadSignal,
} from "../../app-shell/visible-queries";
import { useClock, useOrgTimeZone } from "../../lib/environment";
import { rosterAccess } from "../plan/access";
import { planReads } from "../plan/reads";
import type { PlanIds } from "../plan/reads";
import { usualStaffingKey } from "../plan/usual-staffing";

/** The agenda's counts may be this old; opening the plan reads its roster again. */
const STAFFING_STALE_MS = 600_000;

/** The plan's ids as its own screen asks for them, so both share one read. */
const rosterIds = (row: ServicePlanRow): PlanIds => ({
  serviceTypeId: row.serviceTypeId,
  planId: row.planId,
  seriesId: row.seriesId ?? undefined,
});

/**
 * The plans in the next week that this person can schedule. Their rosters load one at a time
 * behind everything on screen, so the agenda never waits for them.
 */
export const useWeekStaffing = (
  rows: readonly ServicePlanRow[]
): ReadonlySet<string> => {
  const context = useProductClient();
  const cache = useQueryClient();
  const timeZone = useOrgTimeZone();
  const today = formatCalendarDayInTimeZone(useClock().now(), timeZone);
  const online = useIsOnline();
  const readSignal = useVisibleReadSignal();
  const access = useVisibleQuery(sharedReads.access(context));
  const accounts = useVisibleQuery(sharedReads.accounts(context));
  const demo = accounts.data?.demo ?? false;
  const ids = useMemo(
    (): readonly PlanIds[] =>
      access.data === undefined
        ? []
        : weekPlans(rows, timeZone, today).flatMap((row) =>
            demo ||
            rosterAccess(access.data, row.serviceTypeId, false).canSchedule
              ? [rosterIds(row)]
              : []
          ),
    [access.data, demo, rows, timeZone, today]
  );
  useEffect(() => {
    if (!online) {
      return;
    }
    const signal = readSignal();
    for (const plan of ids) {
      void context.scheduler.runSpeculative(async () => {
        await cache.query({
          ...speculativeQuery(planReads.groups(context, plan)),
          staleTime: STAFFING_STALE_MS,
        });
      }, signal);
    }
  }, [cache, context, ids, online, readSignal]);
  return new Set(ids.map((plan) => plan.planId));
};

/** What one plan still needs, from its saved roster; null while unknown or when it's set. */
export const useStaffingNeed = (
  row: ServicePlanRow,
  enabled: boolean
): StaffingNeed | null => {
  const context = useProductClient();
  const cache = useQueryClient();
  const key = planReads.groups(context, rosterIds(row)).queryKey;
  const subscribe = (changed: () => void) =>
    cache.getQueryCache().subscribe(changed);
  const groups = useSyncExternalStore(subscribe, () =>
    cache.getQueryData<TeamPositionGroup[]>(key)
  );
  // Known once one of the service type's plans has been opened; not worth reading here.
  const usualKey = usualStaffingKey(context.scope, row.serviceTypeId);
  const usual = useSyncExternalStore(subscribe, () =>
    cache.getQueryData<UsualPosition[] | null>(usualKey)
  );
  return enabled && groups !== undefined
    ? staffingNeed(foldUsuallyOpen(groups, usual))
    : null;
};
