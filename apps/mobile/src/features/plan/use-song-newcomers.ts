import { serviceTypeAbilities } from "@pcobooster/planning-center-models/access";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { rehearseFirst } from "@pcobooster/planning-center-models/rehearse-first";
import type { Rehearsal } from "@pcobooster/planning-center-models/rehearse-first";
import {
  musiciansOf,
  songNewcomers,
} from "@pcobooster/planning-center-models/song-newcomers";
import type { PlanNewcomers } from "@pcobooster/planning-center-models/song-newcomers";
import type {
  Plan,
  PlanItem,
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

import { useProductClient } from "../../app-shell/queries";
import { useVisibleQuery } from "../../app-shell/visible-queries";
import { useClock, useOrgTimeZone } from "../../lib/environment";
import { planReads } from "./reads";
import type { PlanIds } from "./reads";
import { useSongHistories } from "./runsheet/use-song-histories";
import { usePastSongs } from "./use-past-songs";
import { usePeoplePastPlans } from "./use-people-past-plans";

const NOBODY: PlanNewcomers = { bySong: new Map(), toEverySong: [] };

interface PlanTeam {
  serviceTypeId: string;
  planDate: Date | undefined;
  items: readonly PlanItem[] | undefined;
  groups: readonly TeamPositionGroup[] | undefined;
  times: readonly PlanTime[] | undefined;
}

/** Who may see who is new to a song: people who can schedule, since it is about others. */
const useSchedules = (serviceTypeId: string): boolean => {
  const { data } = useVisibleQuery(planReads.access(useProductClient()));
  return (
    data !== undefined &&
    serviceTypeAbilities(data, serviceTypeId).scheduleLedTeams
  );
};

/** What the past year says about a coming plan's songs and players; null until it can be read. */
const usePlanPast = ({
  serviceTypeId,
  planDate,
  items,
  groups,
  times,
}: PlanTeam) => {
  const orgTimeZone = useOrgTimeZone();
  const now = useClock().now();
  const schedules = useSchedules(serviceTypeId);
  const plan =
    schedules &&
    planDate !== undefined &&
    planDate > now &&
    items !== undefined &&
    groups !== undefined &&
    times !== undefined
      ? { items, times, musicians: musiciansOf(groups, times) }
      : null;
  const songIds =
    plan?.items.flatMap(({ song }) => (song === null ? [] : [song.id])) ?? [];
  const musicians = plan?.musicians ?? [];
  const histories = useSongHistories(songIds);
  const { plans, isSettled } = usePeoplePastPlans(
    songIds.length === 0 ? [] : musicians.map(({ personId }) => personId)
  );
  const todayKey = formatCalendarDayInTimeZone(now, orgTimeZone);
  const { result: newcomers, isSettled: areOrdersSettled } = usePastSongs(
    histories.values(),
    (orderOf) =>
      plan === null
        ? NOBODY
        : songNewcomers(
            plan,
            histories,
            { plans, orderOf },
            todayKey,
            orgTimeZone
          )
  );
  if (plan === null) {
    return null;
  }
  return {
    items: plan.items,
    histories,
    newcomers,
    isSettled: isSettled && areOrdersSettled,
    todayKey,
    orgTimeZone,
  };
};

/** Who on a coming plan's band and vocals is new to which songs. Nobody until all of it is read. */
export const useSongNewcomers = (
  ids: PlanIds,
  plan: Plan | null | undefined,
  items: readonly PlanItem[] | undefined
): PlanNewcomers => {
  const context = useProductClient();
  const schedules = useSchedules(ids.serviceTypeId);
  const planDate = plan?.sortDate;
  const { data: groups } = useVisibleQuery({
    ...planReads.groups(context, {
      ...ids,
      seriesId: plan?.seriesId ?? undefined,
    }),
    enabled: schedules && planDate !== undefined,
  });
  const { data: times } = useVisibleQuery({
    ...planReads.times(context, ids),
    enabled: schedules && planDate !== undefined,
  });
  return (
    usePlanPast({
      serviceTypeId: ids.serviceTypeId,
      planDate,
      items,
      groups,
      times,
    })?.newcomers ?? NOBODY
  );
};

/**
 * The songs of a coming plan to rehearse first, for people who can schedule. Null until everything
 * it goes by has been read, so the list never changes order under someone reading it.
 */
export const useRehearseFirst = (plan: PlanTeam): Rehearsal | null => {
  const past = usePlanPast(plan);
  if (past === null || !past.isSettled) {
    return null;
  }
  const { items, histories, newcomers, todayKey, orgTimeZone } = past;
  return rehearseFirst(items, histories, newcomers, {
    serviceTypeId: plan.serviceTypeId,
    todayKey,
    orgTimeZone,
  });
};
