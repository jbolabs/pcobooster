import { serviceTypeAbilities } from "@pcobooster/planning-center-models/access";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { rehearseFirst } from "@pcobooster/planning-center-models/rehearse-first";
import type { RehearseSong } from "@pcobooster/planning-center-models/rehearse-first";
import {
  musiciansOf,
  songNewcomers,
} from "@pcobooster/planning-center-models/song-newcomers";
import type {
  PlanItem,
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

import { useProductClient } from "../../app-shell/queries";
import { useVisibleQuery } from "../../app-shell/visible-queries";
import { useClock, useOrgTimeZone } from "../../lib/environment";
import { planReads } from "./reads";
import { useSongHistories } from "./runsheet/use-song-histories";
import { usePeoplePastPlans } from "./use-people-past-plans";

/**
 * The songs of a coming plan to rehearse first, for people who can schedule. Null until everything
 * it goes by has been read, so the list never changes order under someone reading it.
 */
export const useRehearseFirst = ({
  serviceTypeId,
  planDate,
  items,
  groups,
  times,
}: {
  serviceTypeId: string;
  planDate: Date | undefined;
  items: readonly PlanItem[] | undefined;
  groups: readonly TeamPositionGroup[] | undefined;
  times: readonly PlanTime[] | undefined;
}): readonly RehearseSong[] | null => {
  const context = useProductClient();
  const timeZone = useOrgTimeZone();
  const now = useClock().now();
  const { data: access } = useVisibleQuery(planReads.access(context));
  const plan =
    access !== undefined &&
    serviceTypeAbilities(access, serviceTypeId).scheduleLedTeams &&
    planDate !== undefined &&
    planDate > now &&
    items !== undefined &&
    groups !== undefined &&
    times !== undefined
      ? { items, times, musicians: musiciansOf(groups, times) }
      : null;
  const songIds =
    plan?.items.flatMap(({ song }) => (song === null ? [] : [song.id])) ?? [];
  const histories = useSongHistories(songIds);
  const { plans, isSettled } = usePeoplePastPlans(
    songIds.length === 0
      ? []
      : (plan?.musicians.map(({ personId }) => personId) ?? [])
  );
  if (plan === null || !isSettled) {
    return null;
  }
  const todayKey = formatCalendarDayInTimeZone(now, timeZone);
  return rehearseFirst(
    plan.items,
    histories,
    songNewcomers(plan, histories, plans, todayKey, timeZone),
    { serviceTypeId, todayKey, orgTimeZone: timeZone }
  );
};
