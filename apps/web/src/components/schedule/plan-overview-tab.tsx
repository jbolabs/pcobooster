import type {
  Plan,
  PlanNoteCategory,
} from "@pcobooster/contracts/http/catalog";
import { usesRoster } from "@pcobooster/planning-center-models/open-seats";
import {
  buildReadinessChecks,
  formatTimeOfDay,
  summarizeOrder,
  summarizeStaffing,
  summarizeTimes,
} from "@pcobooster/planning-center-models/plan-overview";
import type {
  PlanStaffing,
  ServiceOverrun,
} from "@pcobooster/planning-center-models/plan-overview";
import type { SlotRef } from "@pcobooster/planning-center-models/scheduling-notifications";
import { changedSongCount } from "@pcobooster/planning-center-models/seen-songs";
import { serviceLengths } from "@pcobooster/planning-center-models/service-parts";
import type { ServiceLength } from "@pcobooster/planning-center-models/service-parts";
import type {
  PlanItem,
  PlanTime,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useState } from "react";
import type { ComponentProps } from "react";

import { QueryDataBoundary } from "@/components/query-data-boundary";
import type { ReadQueryState } from "@/components/query-data-boundary";
import { PlanFilesBrowser } from "@/components/schedule/plan-files-browser";
import { PlanNotes, PlanNotesPanel } from "@/components/schedule/plan-notes";
import {
  OverviewLayout,
  PeopleCard,
  ReadinessCard,
  SongsCard,
  TimesCard,
} from "@/components/schedule/plan-overview-cards";
import type { PlanRef } from "@/components/schedule/plan-overview-cards";
import type { PickerSeat } from "@/components/schedule/seat-picker";
import type { GetIntentPrefetchProps } from "@/hooks/use-intent-prefetch";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePlanItems } from "@/hooks/use-plan-items";
import { usePlanNotes } from "@/hooks/use-plan-notes";
import { usePlanControls } from "@/hooks/use-planning-center-access";
import { toPlanDateKey } from "@/hooks/use-position-candidates";
import type { RosterConflicts } from "@/hooks/use-roster-conflicts";
import { useCompareSongs } from "@/hooks/use-seen-songs";
import { usePlanNewSongs } from "@/hooks/use-song-histories";
import { useSongNewcomers } from "@/hooks/use-song-newcomers";
import { useSongsWithoutFiles } from "@/hooks/use-songs-without-files";
import { queryKeys } from "@/lib/query-keys";
import { isUpcoming } from "@/lib/schedule/upcoming";

/**
 * Planning Center's public API cannot send scheduling emails, so the notifications check hands
 * off to the plan there and rereads the roster when the scheduler comes back to this tab.
 */
const useRecheckRosterOnReturn = (
  plan: PlanRef & { seriesId: string | null }
) => {
  const queryClient = useQueryClient();
  const [armed, setArmed] = useState(false);
  const onReturn = useEffectEvent(() => {
    if (armed && document.visibilityState === "visible") {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.teamPositions(
          plan.serviceTypeId,
          plan.planId,
          plan.seriesId
        ),
        exact: true,
      });
    }
  });
  useEffect(() => {
    const handleReturn = () => {
      onReturn();
    };
    document.addEventListener("visibilitychange", handleReturn);
    window.addEventListener("focus", handleReturn);
    return () => {
      document.removeEventListener("visibilitychange", handleReturn);
      window.removeEventListener("focus", handleReturn);
    };
  }, []);
  return () => {
    setArmed(true);
  };
};

/** About how much of a note fits on one line of its card. */
const NOTE_LINE_LENGTH = 60;

/** How tall the notes are, counted in the other cards' rows: two lines of a note fill one. */
const noteRows = (categories: readonly PlanNoteCategory[]): number => {
  const lines = categories.flatMap(({ notes }) => [
    2,
    ...notes.map(
      ({ content, teams }) =>
        (teams.length === 0 ? 0 : 1) +
        content
          .split("\n")
          .reduce(
            (total, line) =>
              total + Math.max(1, Math.ceil(line.length / NOTE_LINE_LENGTH)),
            0
          )
    ),
  ]);
  return Math.ceil(lines.reduce((total, count) => total + count, 0) / 2);
};

/** The Notes card, or null when the plan has none; a failed read keeps its place. */
const usePlanNotesCard = ({ serviceTypeId, planId }: PlanRef) => {
  const notesQuery = usePlanNotes(serviceTypeId, planId);
  const categories = notesQuery.data ?? [];
  if (notesQuery.error === null && categories.length === 0) {
    return null;
  }
  return {
    rows: noteRows(categories),
    card: (
      <QueryDataBoundary query={notesQuery} title="Couldn’t load notes">
        {categories.length === 0 ? null : (
          <PlanNotesPanel>
            <PlanNotes categories={categories} surface="screen" />
          </PlanNotesPanel>
        )}
      </QueryDataBoundary>
    ),
  };
};

/** The services whose orders don't fit the time they have. */
const servicesTooLong = (
  services: readonly ServiceLength[],
  timeZone: string
): ServiceOverrun[] =>
  services.flatMap(({ time, planned, slot }) =>
    slot === null || planned <= slot
      ? []
      : [
          {
            service:
              time === null ? null : formatTimeOfDay(time.startsAt, timeZone),
            seconds: planned - slot,
          },
        ]
  );

interface PlanOverviewTabProps {
  serviceTypeId: string;
  planId: string;
  selectedPlan: Plan | null;
  teamPositionsQuery: ReadQueryState<TeamPositionGroup[]>;
  /** Its positions, with the spots usually left open set apart. */
  teamPositionGroups: TeamPositionGroup[] | undefined;
  planTimesQuery: ReadQueryState<PlanTime[]>;
  conflicts: Pick<RosterConflicts, "byPersonId" | "status">;
  getSlotIntentProps: GetIntentPrefetchProps<SlotRef>;
}

/** The plan's songs, marking the new ones for someone who can still change them, and counting what changed. */
const PlanSongsCard = ({
  items,
  groups,
  times,
  selectedPlan,
  canEdit,
  ...card
}: Omit<
  ComponentProps<typeof SongsCard>,
  "newSongs" | "newcomers" | "changedSongs"
> & {
  groups: readonly TeamPositionGroup[] | undefined;
  times: readonly PlanTime[] | undefined;
  items: readonly PlanItem[] | undefined;
  selectedPlan: PlanOverviewTabProps["selectedPlan"];
  canEdit: boolean;
}) => {
  const newSongs = usePlanNewSongs(
    items,
    selectedPlan?.sortDate ?? null,
    canEdit
  );
  const newcomers = useSongNewcomers({
    serviceTypeId: card.plan.serviceTypeId,
    planDate: selectedPlan?.sortDate ?? null,
    items,
    groups,
    times,
  });
  // Only compares: the change itself is on the Plan tab, and counts as seen there.
  const compareSongs = useCompareSongs();
  return (
    <SongsCard
      {...card}
      newSongs={newSongs}
      newcomers={newcomers}
      changedSongs={
        items === undefined
          ? 0
          : changedSongCount(items, compareSongs(card.plan.planId, items))
      }
    />
  );
};

/** A plan's home: what's ready, what isn't, and a way into each view. */
export const PlanOverviewTab = ({
  serviceTypeId,
  planId,
  selectedPlan,
  teamPositionsQuery,
  teamPositionGroups,
  planTimesQuery,
  conflicts,
  getSlotIntentProps,
}: PlanOverviewTabProps) => {
  const plan: PlanRef = { serviceTypeId, planId };
  const { editPlan, schedule: canSchedule } = usePlanControls(serviceTypeId);
  const canPrepare = editPlan || canSchedule;
  const timeZone = useOrganizationTimeZone();
  const armRosterRecheck = useRecheckRosterOnReturn({
    ...plan,
    seriesId: selectedPlan?.seriesId ?? null,
  });
  const planningCenterUrl = selectedPlan?.planningCenterUrl ?? null;
  const planItemsQuery = usePlanItems(serviceTypeId, planId);
  const notes = usePlanNotesCard(plan);
  const { data: planItems } = planItemsQuery;
  const { data: planTimes } = planTimesQuery;

  const staffing =
    teamPositionGroups === undefined
      ? null
      : summarizeStaffing(teamPositionGroups);
  const dateKey = toPlanDateKey(selectedPlan?.sortDate ?? null);
  const upcoming = dateKey !== null && isUpcoming(dateKey);
  const withoutFiles = useSongsWithoutFiles({
    ...plan,
    items: planItems,
    upcoming,
  });
  const seatFor = ({
    teamId,
    positionId,
  }: PlanStaffing["openPositions"][number]): PickerSeat | null => {
    const position = teamPositionGroups
      ?.find((group) => group.teamId === teamId)
      ?.positions.find(({ id }) => id === positionId);
    return upcoming && position !== undefined && usesRoster(position)
      ? { ...plan, dateKey, position }
      : null;
  };
  const order = planItems === undefined ? null : summarizeOrder(planItems);
  const schedule = planTimes === undefined ? null : summarizeTimes(planTimes);
  const knowsTimes = planTimes !== undefined || planTimesQuery.error !== null;
  const services =
    planItems === undefined || !knowsTimes
      ? null
      : serviceLengths(planItems, planTimes ?? []);
  const checks = buildReadinessChecks({
    staffing,
    order,
    schedule,
    // Whether it fits only matters while there is time to cut something.
    tooLong: upcoming ? servicesTooLong(services ?? [], timeZone) : [],
    songsWithoutFiles: withoutFiles.itemIds.size,
    peopleInConflict: conflicts.byPersonId.size,
  });
  const queries = [teamPositionsQuery, planItemsQuery, planTimesQuery];
  const isLoading = queries.some(
    (query) => query.data === undefined && query.error === null
  );
  const incomplete = queries.some((query) => query.error !== null);

  return (
    <OverviewLayout
      readiness={
        canPrepare ? (
          <ReadinessCard
            plan={plan}
            checks={checks}
            isLoading={isLoading}
            incomplete={incomplete}
            lateChecks={[conflicts.status, withoutFiles.status]}
            planningCenterUrl={planningCenterUrl}
            onOpenPlanningCenter={armRosterRecheck}
          />
        ) : null
      }
      staffing={staffing}
      order={order}
      schedule={schedule}
      people={
        <QueryDataBoundary
          query={teamPositionsQuery}
          title="Couldn’t load people"
        >
          <PeopleCard
            plan={plan}
            staffing={staffing}
            seatFor={seatFor}
            getSlotIntentProps={getSlotIntentProps}
          />
        </QueryDataBoundary>
      }
      songs={
        <QueryDataBoundary query={planItemsQuery} title="Couldn’t load songs">
          <PlanSongsCard
            items={planItems}
            groups={teamPositionGroups}
            times={planTimes}
            selectedPlan={selectedPlan}
            canEdit={editPlan}
            plan={plan}
            order={order}
            services={services}
            withoutFiles={withoutFiles.itemIds}
          />
        </QueryDataBoundary>
      }
      times={
        <QueryDataBoundary query={planTimesQuery} title="Couldn’t load times">
          <TimesCard plan={plan} schedule={schedule} />
        </QueryDataBoundary>
      }
      notes={notes}
      files={
        <PlanFilesBrowser
          key={`${serviceTypeId}:${planId}`}
          serviceTypeId={serviceTypeId}
          planId={planId}
          items={planItems ?? []}
        />
      }
    />
  );
};
