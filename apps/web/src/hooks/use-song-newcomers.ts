import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { rehearseFirst } from "@pcobooster/planning-center-models/rehearse-first";
import type { Rehearsal } from "@pcobooster/planning-center-models/rehearse-first";
import {
  musiciansOf,
  newcomersTo,
  playersAfter,
  songNewcomers,
} from "@pcobooster/planning-center-models/song-newcomers";
import type {
  Musician,
  PlanNewcomers,
  SongNewcomers,
} from "@pcobooster/planning-center-models/song-newcomers";
import type {
  PlanItem,
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";

import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePastSongs } from "@/hooks/use-past-songs";
import { usePeoplePastPlans } from "@/hooks/use-people-past-plans";
import { useServiceTypeAbilities } from "@/hooks/use-planning-center-access";
import { useSongHistories } from "@/hooks/use-song-histories";
import { currentDate } from "@/lib/clock";
import { isUpcoming } from "@/lib/schedule/upcoming";

const NO_GROUPS: readonly TeamPositionGroup[] = [];
const NO_ITEMS: readonly PlanItem[] = [];

interface PlanTeam {
  serviceTypeId: string | null;
  planDate: Date | null;
  groups: readonly TeamPositionGroup[] | null | undefined;
  times: readonly PlanTime[] | undefined;
}

/** A coming plan's band and vocals; nobody for people who can't schedule, since it names others. */
const useMusicians = ({
  serviceTypeId,
  planDate,
  groups,
  times,
}: PlanTeam): readonly Musician[] => {
  const abilities = useServiceTypeAbilities(serviceTypeId);
  return abilities?.scheduleLedTeams === true &&
    times !== undefined &&
    planDate !== null &&
    isUpcoming(planDate.toISOString())
    ? musiciansOf(groups ?? NO_GROUPS, times)
    : [];
};

/** What the songs' and the people's past year say; read only when there is both. */
const usePasts = (
  songIds: readonly string[],
  musicians: readonly Musician[]
) => {
  const wanted = musicians.length > 0 && songIds.length > 0;
  const histories = useSongHistories(wanted ? songIds : []);
  const { plans, failure } = usePeoplePastPlans(
    musicians.map(({ personId }) => personId),
    { enabled: wanted }
  );
  return {
    histories,
    plans,
    /** Whether the people's past is read, or never will be. */
    isSettled: !wanted || plans.size > 0 || failure !== null,
  };
};

/**
 * Who on a coming plan's band and vocals is new to which songs. Empty until the order, the team, the times and everyone's past are known.
 */
export const useSongNewcomers = ({
  items = NO_ITEMS,
  ...team
}: PlanTeam & {
  items: readonly PlanItem[] | undefined;
}): PlanNewcomers => {
  const timeZone = useOrganizationTimeZone();
  const musicians = useMusicians(team);
  const { histories, plans } = usePasts(
    items.flatMap(({ song }) => (song === null ? [] : [song.id])),
    musicians
  );
  return usePastSongs(histories.values(), (orderOf) =>
    songNewcomers(
      { items, times: team.times ?? [], musicians },
      histories,
      { plans, orderOf },
      formatCalendarDayInTimeZone(currentDate(), timeZone),
      timeZone
    )
  ).result;
};

/** Who would play a song added to the plan after that item. */
export const useSongPlayers = ({
  items,
  afterItemId,
  ...team
}: PlanTeam & {
  items: readonly PlanItem[];
  afterItemId: string | null;
}): readonly Musician[] =>
  playersAfter(
    { items, times: team.times ?? [], musicians: useMusicians(team) },
    afterItemId
  );

/** By song id, who of the players is new to the songs on offer. */
export const useNewcomersTo = (
  songIds: readonly string[],
  players: readonly Musician[]
): ReadonlyMap<string, SongNewcomers> => {
  const timeZone = useOrganizationTimeZone();
  const { histories, plans } = usePasts(songIds, players);
  const todayKey = formatCalendarDayInTimeZone(currentDate(), timeZone);
  return usePastSongs(
    histories.values(),
    (orderOf) =>
      new Map(
        songIds.flatMap((songId): [string, SongNewcomers][] => {
          const found = newcomersTo(
            songId,
            histories,
            players,
            { plans, orderOf },
            todayKey,
            timeZone
          );
          return found === null ? [] : [[songId, found]];
        })
      )
  ).result;
};

/**
 * The songs of a coming plan to rehearse first, for people who can schedule. Null until everything
 * it goes by has been read, so the list never changes order under someone reading it.
 */
export const useRehearseFirst = ({
  items,
  ...team
}: PlanTeam & {
  serviceTypeId: string;
  items: readonly PlanItem[];
}): Rehearsal | null => {
  const { serviceTypeId, planDate, groups, times } = team;
  const timeZone = useOrganizationTimeZone();
  const abilities = useServiceTypeAbilities(serviceTypeId);
  const wanted =
    abilities?.scheduleLedTeams === true &&
    groups !== null &&
    groups !== undefined &&
    times !== undefined &&
    planDate !== null &&
    isUpcoming(planDate.toISOString());
  const songIds = items.flatMap(({ song }) => (song === null ? [] : [song.id]));
  const histories = useSongHistories(wanted ? songIds : []);
  const musicians = useMusicians(team);
  const { plans, isSettled } = usePasts(songIds, musicians);
  const todayKey = formatCalendarDayInTimeZone(currentDate(), timeZone);
  const newcomers = usePastSongs(histories.values(), (orderOf) =>
    songNewcomers(
      { items, times: times ?? [], musicians },
      histories,
      { plans, orderOf },
      todayKey,
      timeZone
    )
  );
  if (!wanted || !isSettled || !newcomers.isSettled) {
    return null;
  }
  return rehearseFirst(items, histories, newcomers.result, {
    serviceTypeId,
    todayKey,
    orgTimeZone: timeZone,
  });
};
