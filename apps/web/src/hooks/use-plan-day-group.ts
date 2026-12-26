import {
  Add01Icon,
  MusicNote03Icon,
  UserAdd01Icon,
} from "@hugeicons/core-free-icons";
import {
  ALL_PLAN_CONTROLS,
  planControls,
} from "@pcobooster/planning-center-models/access";
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";

import type {
  PaletteEntry,
  PaletteGroup,
} from "@/components/command-palette/palette-entry";
import { addSongsToSet } from "@/hooks/use-add-songs-to-set";
import { useSongResults } from "@/hooks/use-command-results";
import type { SongResult } from "@/hooks/use-command-results";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePersonDayEntries } from "@/hooks/use-person-day-entries";
import type { PlanRoster } from "@/hooks/use-person-day-entries";
import { createPlanItemsQueryOptions } from "@/hooks/use-plan-items";
import { planServicesOf } from "@/hooks/use-plan-services";
import { createPlanTimesQueryOptions } from "@/hooks/use-plan-times";
import {
  useEditableServiceTypes,
  usePlanningCenterAccess,
} from "@/hooks/use-planning-center-access";
import { useServiceTypes } from "@/hooks/use-service-types";
import { useSettledValue } from "@/hooks/use-settled-value";
import { createTeamPositionsQueryOptions } from "@/hooks/use-team-positions";
import { rankCommands } from "@/lib/command-search";
import { isWaiting } from "@/lib/is-waiting";
import { loadFailureOf } from "@/lib/load-failure";
import { planDaySearch, plansOnDay } from "@/lib/plan-day-search";
import { planSlotLink, planWorkspaceLink } from "@/lib/schedule-navigation";

/** Above every page: a date and something else can only mean this. */
const NAMED_DATE_SCORE = 4;
/** A song’s own title can hold "Sunday", so that only follows the pages found. */
const NAMED_WEEKDAY_SCORE = 0;
/** Its title, not only its author or a theme. */
const MATCHES_TITLE = 2;
const SONGS_OFFERED = 2;
const POSITIONS_OFFERED = 4;
/** A day rarely has more, and each costs its own reads. */
const PLANS_READ = 3;
/** "jan 1" on the way to "jan 10" reads nothing. */
const DAY_SETTLE_MS = 250;
const NO_PLANS: readonly ServicePlanRow[] = [];

/** Each song on each of the day’s services: to add, or to open where it already is. */
const useSongEntries = (
  plans: readonly ServicePlanRow[],
  songs: readonly SongResult[],
  dateLabel: string
) => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const timeZone = useOrganizationTimeZone();
  const { data: serviceTypes } = useServiceTypes();
  const editable = new Set(
    useEditableServiceTypes(serviceTypes ?? []).map(({ id }) => id)
  );
  const editablePlans =
    songs.length === 0
      ? []
      : plans.filter(({ serviceTypeId }) => editable.has(serviceTypeId));
  const orders = useQueries({
    queries: editablePlans.map(({ serviceTypeId, planId }) =>
      createPlanItemsQueryOptions(serviceTypeId, planId)
    ),
  });
  const times = useQueries({
    queries: editablePlans.map(({ serviceTypeId, planId }) =>
      createPlanTimesQueryOptions(serviceTypeId, planId)
    ),
  });
  const entries = songs.flatMap((song) =>
    editablePlans.flatMap((plan, index): PaletteEntry[] => {
      const { serviceTypeId, planId, serviceTypeName } = plan;
      const items = orders[index]?.data;
      const planTimes = times[index];
      if (
        items === undefined ||
        planTimes === undefined ||
        isWaiting(planTimes)
      ) {
        return [];
      }
      const id = `add:${song.id}:${planId}`;
      const serviceName = plans.length > 1 ? serviceTypeName : null;
      if (items.some((item) => item.song?.id === song.id)) {
        return [
          {
            id,
            icon: MusicNote03Icon,
            label: song.title,
            detail: serviceName,
            meta: "On this plan",
            run: () => {
              void navigate(planWorkspaceLink(serviceTypeId, planId, "plan"));
            },
          },
        ];
      }
      const services = planServicesOf(items, planTimes.data ?? [], timeZone);
      return (services.length === 0 ? [null] : services).map((service) => ({
        id: `${id}:${service?.timeId ?? ""}`,
        icon: Add01Icon,
        label: `Add ${song.title}`,
        detail: serviceName,
        meta: service?.label,
        run: () => {
          addSongsToSet(
            queryClient,
            { serviceTypeId, planId, timeId: service?.timeId ?? null },
            [serviceName, dateLabel, service?.label]
              .flatMap((part) => part ?? [])
              .join(", "),
            [
              {
                song: {
                  ...song,
                  themes: "",
                  hidden: false,
                  lastScheduledAt: null,
                },
                earlier: null,
                optimisticItemId: `optimistic-song-${song.id}-${crypto.randomUUID()}`,
              },
            ]
          );
        },
      }));
    })
  );
  return { entries, queries: [...orders, ...times] };
};

/** The day’s plans the signed-in person schedules, with the positions they may fill. */
const useSchedulablePlans = (plans: readonly ServicePlanRow[]) => {
  const { snapshot, demo } = usePlanningCenterAccess();
  const controlsOf = (serviceTypeId: string) => {
    if (demo) {
      return ALL_PLAN_CONTROLS;
    }
    return snapshot === null ? null : planControls(snapshot, serviceTypeId);
  };
  const schedulable = plans.filter(
    ({ serviceTypeId }) => controlsOf(serviceTypeId)?.schedule === true
  );
  const queries = useQueries({
    queries: schedulable.map(({ serviceTypeId, planId, seriesId }) =>
      createTeamPositionsQueryOptions(serviceTypeId, planId, seriesId)
    ),
  });
  const rosters = schedulable.flatMap((plan, index): PlanRoster[] => {
    const groups = queries[index]?.data;
    return groups === undefined
      ? []
      : [
          {
            plan,
            groups,
            canScheduleTeam: (teamId) =>
              controlsOf(plan.serviceTypeId)?.canScheduleTeam(teamId) === true,
          },
        ];
  });
  return { rosters, queries };
};

/** Positions the signed-in person schedules on the day’s plans, those still open first. */
const usePositionEntries = (
  rosters: readonly PlanRoster[],
  rest: string,
  severalPlans: boolean
) => {
  const navigate = useNavigate();
  const positions = rosters
    .flatMap(({ plan, groups, canScheduleTeam }) =>
      groups.flatMap(({ teamId, teamName, positions: ofTeam }) =>
        canScheduleTeam(teamId)
          ? ofTeam.map(({ id, name, neededCount }) => ({
              plan,
              teamId,
              teamName,
              positionId: id,
              name,
              open: Math.max(0, neededCount ?? 0),
            }))
          : []
      )
    )
    .toSorted((a, b) => Number(b.open > 0) - Number(a.open > 0));
  return rankCommands(
    positions,
    ({ name, teamName }) => ({ label: name, keywords: teamName }),
    rest,
    POSITIONS_OFFERED
  ).map(({ item: { plan, teamId, teamName, positionId, name, open } }) => ({
    id: `position:${plan.planId}:${teamId}:${positionId}`,
    icon: UserAdd01Icon,
    label: name,
    detail: severalPlans ? `${teamName}, ${plan.serviceTypeName}` : teamName,
    meta: open > 0 ? `${open} open` : undefined,
    run: () => {
      void navigate(
        planSlotLink({
          serviceTypeId: plan.serviceTypeId,
          planId: plan.planId,
          view: "assign",
          teamId,
          positionId,
        })
      );
    },
  }));
};

/**
 * What a search that names a coming day can do there: "goodness jan 10" adds the song, "drums
 * jan 10" opens the position, and "eden jan 10" schedules Eden. Its plans are read only once the search has named their day.
 */
export const usePlanDayGroup = (
  query: string,
  upcoming: readonly ServicePlanRow[],
  now: Date
) => {
  const timeZone = useOrganizationTimeZone();
  const search = planDaySearch(query);
  const plans =
    search === null
      ? NO_PLANS
      : plansOnDay(upcoming, search.day, timeZone, now).slice(0, PLANS_READ);
  const [first] = plans;
  const dateLabel =
    first === undefined
      ? ""
      : formatCalendarDateLabel(first.sortDate, timeZone, "weekdayMonthDay");
  const settled = useSettledValue(dateLabel, DAY_SETTLE_MS) === dateLabel;
  const rest = first === undefined || search === null ? "" : search.rest;
  const songResults = useSongResults(rest, now);
  const songs =
    rest === ""
      ? []
      : songResults.results
          .flatMap(({ item, score }) => (score >= MATCHES_TITLE ? [item] : []))
          .slice(0, SONGS_OFFERED);
  const read = settled ? plans : NO_PLANS;
  const songEntries = useSongEntries(read, songs, dateLabel);
  const schedulable = useSchedulablePlans(read);
  const positionEntries = usePositionEntries(
    schedulable.rosters,
    rest,
    plans.length > 1
  );
  const people = usePersonDayEntries(schedulable.rosters, rest, dateLabel);
  const queries = [
    ...songEntries.queries,
    ...schedulable.queries,
    ...people.queries,
  ];
  const group: PaletteGroup = {
    heading: dateLabel,
    score: search?.day.kind === "date" ? NAMED_DATE_SCORE : NAMED_WEEKDAY_SCORE,
    entries: [...songEntries.entries, ...people.entries, ...positionEntries],
  };
  return {
    group,
    loading: !settled || queries.some(isWaiting),
    failure: loadFailureOf(queries),
  };
};
