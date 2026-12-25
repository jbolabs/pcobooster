import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  musiciansOf,
  songNewcomers,
} from "@pcobooster/planning-center-models/song-newcomers";
import type { SongNewcomers } from "@pcobooster/planning-center-models/song-newcomers";
import type {
  PlanItem,
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePeoplePastPlans } from "@/hooks/use-people-past-plans";
import { useServiceTypeAbilities } from "@/hooks/use-planning-center-access";
import { useSongHistories } from "@/hooks/use-song-histories";
import { currentDate } from "@/lib/clock";
import { isUpcoming } from "@/lib/schedule/upcoming";

const NO_GROUPS: readonly TeamPositionGroup[] = [];
const NO_ITEMS: readonly PlanItem[] = [];

/**
 * By item id, who on a coming plan's band and vocals hasn't been on a plan with the song in the
 * past year. Only for people who can schedule, since it names others. Empty until the order, the
 * team, the times and everyone's past are known.
 */
export const useSongNewcomers = ({
  serviceTypeId,
  planDate,
  items = NO_ITEMS,
  groups,
  times,
}: {
  serviceTypeId: string | null;
  planDate: Date | null;
  items: readonly PlanItem[] | undefined;
  groups: readonly TeamPositionGroup[] | null | undefined;
  times: readonly PlanTime[] | undefined;
}): ReadonlyMap<string, SongNewcomers> => {
  const timeZone = useOrganizationTimeZone();
  const abilities = useServiceTypeAbilities(serviceTypeId);
  const musicians =
    abilities?.scheduleLedTeams === true &&
    times !== undefined &&
    planDate !== null &&
    isUpcoming(planDate.toISOString())
      ? musiciansOf(groups ?? NO_GROUPS, times)
      : [];
  const songIds = items.flatMap(({ song }) => (song === null ? [] : [song.id]));
  const wanted = musicians.length > 0 && songIds.length > 0;
  const histories = useSongHistories(wanted ? songIds : []);
  const { plans } = usePeoplePastPlans(
    musicians.map(({ personId }) => personId),
    { enabled: wanted }
  );
  return songNewcomers(
    { items, times: times ?? [], musicians },
    histories,
    plans,
    formatCalendarDayInTimeZone(currentDate(), timeZone),
    timeZone
  );
};
