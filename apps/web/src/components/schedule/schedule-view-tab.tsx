import { getInitials } from "@pcobooster/planning-center-models/initials";
import { partitionPeopleForRecommendationStrip } from "@pcobooster/planning-center-models/recommendation-strip-order";
import {
  getPositionNotificationStates,
  getSchedulingNotificationState,
} from "@pcobooster/planning-center-models/scheduling-notifications";
import type {
  SchedulingNotificationState,
  SlotRef,
} from "@pcobooster/planning-center-models/scheduling-notifications";
import { matchesSearchText } from "@pcobooster/planning-center-models/search-text";
import { summarizeTeamTiredness } from "@pcobooster/planning-center-models/tiredness";
import type {
  FilledPositionPerson,
  PersonWithAvailability,
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import { allOpenSlots } from "@pcobooster/planning-center-models/usual-staffing";
import { ArrowRight } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { LoadErrorAlert } from "@/components/load-error";
import { PageScrollArea } from "@/components/page-shell";
import type { AddPosition } from "@/components/schedule/add-position-popover";
import { CandidateListProgress } from "@/components/schedule/candidate-list-progress";
import { NeededSlotsStepper } from "@/components/schedule/needed-slots-stepper";
import { PlanPersonStatusMenu } from "@/components/schedule/plan-person-status-menu";
import type { PlanPersonStatusValue } from "@/components/schedule/plan-person-status-menu";
import { ScheduleCandidateTile } from "@/components/schedule/schedule-candidate-tile";
import { ScheduleDayDates } from "@/components/schedule/schedule-day-bars";
import { CandidateListSkeleton } from "@/components/schedule/schedule-skeletons";
import { UnsentNotificationMark } from "@/components/schedule/scheduling-notification-mark";
import { SectionLabel } from "@/components/schedule/section-label";
import { SelectedPositionHeader } from "@/components/schedule/selected-position-header";
import { SomeoneElseRow } from "@/components/schedule/someone-else-row";
import {
  AddTeamButton,
  NoPositions,
  TeamRoster,
} from "@/components/schedule/team-roster";
import { ScreenfulFirst } from "@/components/screenful-first";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Item, ItemList } from "@/components/ui/item";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { GetIntentPrefetchProps } from "@/hooks/use-intent-prefetch";
import { useMediaQuery } from "@/hooks/use-media-query";
import { toPlanDateKey } from "@/hooks/use-position-candidates";
import type { PositionCandidateList } from "@/hooks/use-position-candidates";
import { useRevealOnLoad } from "@/hooks/use-reveal-on-load";
import { useShowScheduleHistory } from "@/hooks/use-show-schedule-history";
import { useSongsDone } from "@/hooks/use-songs-done";
import { ReplayMask } from "@/lib/replay-mask";
import { findNextOpenPosition } from "@/lib/schedule/open-positions";
import { cn } from "@/lib/utils";

/** More people than any screen shows before scrolling. */
const CANDIDATES_ON_SCREEN = 10;

interface ScheduleViewTabProps {
  /** Shown above the positions, such as the button that suggests a lineup. */
  rosterAction?: ReactNode;
  teamPositionsLoading: boolean;
  teamPositionGroups: TeamPositionGroup[] | undefined;
  collapsedTeams: Record<string, boolean>;
  selectedTeam: string | null;
  selectedPosition: string | null;
  /** Null for positions without a roster (custom or plan-member positions). */
  candidateList: PositionCandidateList | null;
  selectedServiceTypeId: string | null;
  selectedPlanId: string | null;
  planReferenceDate?: Date | null;
  onToggleTeam: (teamId: string) => void;
  onSelectSlot: (slot: SlotRef, options?: { replace?: boolean }) => void;
  onClearSlot: () => void;
  getSlotIntentProps?: GetIntentPrefetchProps<SlotRef>;
  onAddPosition?: AddPosition;
  onScheduleSuccess?: () => void;
  onScheduleError: (message: string) => void;
}

const findSelectedSlotInfo = (
  teamPositionGroups: TeamPositionGroup[] | undefined,
  selectedTeam: string | null,
  selectedPosition: string | null
) => {
  if (
    selectedTeam === null ||
    selectedTeam === "" ||
    selectedPosition === null ||
    selectedPosition === "" ||
    teamPositionGroups === undefined
  ) {
    return null;
  }
  for (const group of teamPositionGroups) {
    if (group.teamId !== selectedTeam) {
      continue;
    }
    const position = group.positions.find((row) => row.id === selectedPosition);
    if (position !== undefined) {
      return {
        teamName: group.teamName,
        positionName: position.name,
        position,
      };
    }
  }
  return null;
};

const TemporaryFilledPersonRow = ({
  person,
  serviceTypeId,
  planId,
  teamId,
  positionId,
  onSuccess,
  onError,
}: {
  person: FilledPositionPerson;
  serviceTypeId?: string | null;
  planId?: string | null;
  teamId?: string | null;
  positionId?: string | null;
  onSuccess?: () => void;
  onError?: (message: string) => void;
}) => {
  const currentStatus: PlanPersonStatusValue =
    person.status === "confirmed" ? "confirmed" : "scheduled";

  return (
    <article className="group/row hover:bg-muted/30 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5">
      <Avatar size="default">
        <AvatarImage src={person.photoThumbnailUrl ?? undefined} alt="" />
        <AvatarFallback>{getInitials(person.name)}</AvatarFallback>
      </Avatar>

      <div className="min-w-0">
        <p className="text-foreground truncate text-sm leading-tight font-medium">
          <ReplayMask>{person.name}</ReplayMask>
        </p>
      </div>

      <div className="flex items-center gap-2">
        {getSchedulingNotificationState(person.notification) === "unsent" ? (
          <UnsentNotificationMark />
        ) : null}
        <PlanPersonStatusMenu
          planPersonId={person.planPersonId}
          serviceTypeId={serviceTypeId}
          personId={person.id}
          personName={person.name}
          planId={planId}
          teamId={teamId}
          positionId={positionId}
          currentStatus={currentStatus}
          onSuccess={onSuccess}
          onError={onError}
        />
      </div>
    </article>
  );
};

/** Where to go once this position is full. */
const NextOpenRow = ({
  groups,
  teamId,
  positionId,
  onSelectSlot,
  getSlotIntentProps,
}: {
  groups: readonly TeamPositionGroup[] | undefined;
  teamId: string | null;
  positionId: string | null;
  onSelectSlot: (slot: SlotRef) => void;
  getSlotIntentProps?: GetIntentPrefetchProps<SlotRef>;
}) => {
  const slot =
    teamId === null || positionId === null
      ? null
      : findNextOpenPosition(groups ?? [], { teamId, positionId });
  if (slot === null) {
    return null;
  }
  return (
    <Item
      size="sm"
      render={
        <button type="button" aria-label={`Next open: ${slot.positionName}`} />
      }
      {...getSlotIntentProps?.(slot)}
      onClick={() => {
        onSelectSlot(slot);
      }}
    >
      <span className="text-muted-foreground flex size-8 shrink-0 items-center justify-center">
        <ArrowRight className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 truncate text-sm">
        <span className="text-muted-foreground">Next open:</span>{" "}
        <span className="font-medium">{slot.positionName}</span>
      </span>
    </Item>
  );
};

interface SchedulePeopleListProps {
  groups: readonly TeamPositionGroup[] | undefined;
  onSelectSlot: (slot: SlotRef) => void;
  getSlotIntentProps?: GetIntentPrefetchProps<SlotRef>;
  showHistory: boolean;
  candidateList: PositionCandidateList | null;
  selectedSlotUsesCustomPosition: boolean;
  position: TeamPosition | null;
  notificationStates: ReadonlyMap<string, SchedulingNotificationState>;
  onSlot: PersonWithAvailability[];
  candidates: PersonWithAvailability[];
  exceptions: PersonWithAvailability[];
  /** The name typed above the list. */
  filter: string;
  selectedServiceTypeId: string | null;
  selectedPlanId: string | null;
  planReferenceDate?: Date | null;
  selectedTeam: string | null;
  selectedPosition: string | null;
  teamName?: string;
  positionName?: string;
  onScheduleSuccess?: () => void;
  onScheduleError: (message: string) => void;
}

/** What a candidate's row can't show yet, or at all. */
const missingPartsOf = (list: PositionCandidateList | null) => ({
  scorePending: list !== null && !list.complete && list.partFailure === null,
  historyUnknown: list?.historyUnknown ?? false,
});

/** How the list is coming along, or that it didn't load. */
const CandidateListStatus = ({
  list,
}: {
  list: PositionCandidateList | null;
}) => {
  if (list === null) {
    return null;
  }
  return list.listFailure === null ? (
    <CandidateListProgress
      progress={list.progress}
      isFetching={list.isFetching}
      isEnriching={list.isEnriching}
      failure={list.partFailure}
    />
  ) : (
    <LoadErrorAlert
      title="Couldn’t load people for this position"
      error={list.listFailure.error}
      retrying={list.listFailure.retrying}
      onRetry={list.listFailure.handleRetry}
    />
  );
};

/** The name typed, when nobody shown for the position has it. */
const missingNameOf = (
  filter: string,
  matches: readonly PersonWithAvailability[],
  scheduledNames: readonly string[]
): string =>
  matches.length > 0 ||
  scheduledNames.some((name) => matchesSearchText(filter, name))
    ? ""
    : filter;

const SchedulePeopleList = ({
  groups,
  onSelectSlot,
  getSlotIntentProps,
  candidateList,
  selectedSlotUsesCustomPosition,
  position,
  notificationStates,
  onSlot,
  candidates,
  exceptions,
  filter,
  selectedServiceTypeId,
  selectedPlanId,
  planReferenceDate = null,
  selectedTeam,
  selectedPosition,
  teamName,
  positionName,
  onScheduleSuccess,
  onScheduleError,
  showHistory,
}: SchedulePeopleListProps) => {
  const peopleLoading = candidateList?.isLoading ?? false;
  const missingParts = missingPartsOf(candidateList);
  const revealClassName = useRevealOnLoad(peopleLoading);
  const songsDone = useSongsDone(
    {
      serviceTypeId: selectedServiceTypeId,
      planId: selectedPlanId,
      planDate: planReferenceDate,
      teamName: teamName ?? "",
      positionName: positionName ?? "",
    },
    [...onSlot, ...candidates].map(({ id }) => id)
  );
  const personTileKey = (person: PersonWithAvailability) =>
    [
      person.id,
      selectedServiceTypeId ?? "no-st",
      selectedPlanId ?? "no-plan",
      selectedTeam ?? "no-team",
      selectedPosition ?? "no-position",
    ].join(":");

  if (peopleLoading) {
    return <CandidateListSkeleton />;
  }

  const filledPeople = position?.filledPeople ?? [];
  const onSlotIds = new Set(onSlot.map((person) => person.id));
  // People on the slot who are not on the position's roster, such as one-off additions.
  const offRosterFilled = filledPeople.filter(
    (person) => !onSlotIds.has(person.personId ?? person.id)
  );
  const open = position === null ? 0 : allOpenSlots(position);
  const filledCount = onSlot.length + offRosterFilled.length;
  const dates = showHistory ? (
    <ScheduleDayDates planReferenceDate={planReferenceDate} />
  ) : undefined;
  const renderTile = (person: PersonWithAvailability) => (
    <ScheduleCandidateTile
      key={personTileKey(person)}
      person={person}
      notNotified={notificationStates.get(person.id) === "unsent"}
      serviceTypeId={selectedServiceTypeId}
      planId={selectedPlanId}
      planReferenceDate={planReferenceDate}
      teamId={selectedTeam}
      positionId={selectedPosition}
      teamName={teamName}
      positionName={positionName}
      oneOff={selectedSlotUsesCustomPosition}
      {...missingParts}
      songsDone={songsDone}
      showHistory={showHistory}
      onScheduleSuccess={onScheduleSuccess}
      onScheduleError={onScheduleError}
    />
  );

  return (
    <div
      className={cn(
        "@container/people relative flex min-h-0 flex-col gap-4 pb-4 sm:gap-5",
        revealClassName
      )}
    >
      <CandidateListStatus list={candidateList} />

      {filledCount === 0 ? null : (
        <section className="flex flex-col">
          <SectionLabel
            title="Scheduled"
            count={filledCount}
            dates={onSlot.length > 0 ? dates : undefined}
          />
          <ItemList bleed="phone">
            {onSlot.map(renderTile)}
            {offRosterFilled.map((person) => (
              <TemporaryFilledPersonRow
                key={`${selectedPosition}:${person.planPersonId}`}
                person={person}
                serviceTypeId={selectedServiceTypeId}
                planId={selectedPlanId}
                teamId={selectedTeam}
                positionId={selectedPosition}
                onSuccess={onScheduleSuccess}
                onError={onScheduleError}
              />
            ))}
            {open === 0 ? (
              <NextOpenRow
                groups={groups}
                teamId={selectedTeam}
                positionId={selectedPosition}
                onSelectSlot={onSelectSlot}
                getSlotIntentProps={getSlotIntentProps}
              />
            ) : null}
          </ItemList>
        </section>
      )}

      <section className="flex flex-col">
        <SectionLabel
          title="Add someone"
          count={
            open > 0 ? (
              <span className="text-status-declined">{open} open</span>
            ) : null
          }
          dates={candidates.length > 0 ? dates : undefined}
        />
        <ItemList bleed="phone">
          <ScreenfulFirst items={candidates} count={CANDIDATES_ON_SCREEN}>
            {renderTile}
          </ScreenfulFirst>
          {candidates.length === 0 &&
          filter === "" &&
          selectedSlotUsesCustomPosition ? (
            <p className="text-muted-foreground px-4 py-2.5 text-sm">
              This position has no roster. Search for anyone below.
            </p>
          ) : null}
          <SomeoneElseRow
            missingName={missingNameOf(
              filter,
              [...candidates, ...exceptions],
              [
                ...onSlot.map((person) => person.fullName),
                ...offRosterFilled.map((person) => person.name),
              ]
            )}
            serviceTypeId={selectedServiceTypeId}
            planId={selectedPlanId}
            teamId={selectedTeam}
            positionId={selectedPosition}
            teamName={teamName}
            positionName={positionName}
            onScheduleSuccess={onScheduleSuccess}
            onScheduleError={onScheduleError}
          />
        </ItemList>
      </section>

      {exceptions.length > 0 ? (
        <section className="flex flex-col">
          <SectionLabel
            title="Unavailable"
            count={exceptions.length}
            dates={dates}
          />
          <ItemList variant="dimmed" bleed="phone">
            {exceptions.map(renderTile)}
          </ItemList>
        </section>
      ) : null}
    </div>
  );
};

const useNameFilter = (
  people: PersonWithAvailability[],
  filter: string
): PersonWithAvailability[] =>
  useMemo(
    () => people.filter(({ fullName }) => matchesSearchText(filter, fullName)),
    [people, filter]
  );

const ScheduleViewContent = ({
  rosterAction,
  teamPositionsLoading,
  teamPositionGroups,
  collapsedTeams,
  selectedTeam,
  selectedPosition,
  candidateList,
  selectedServiceTypeId,
  selectedPlanId,
  planReferenceDate = null,
  onToggleTeam,
  onSelectSlot,
  onClearSlot,
  getSlotIntentProps,
  onAddPosition,
  onScheduleSuccess,
  onScheduleError,
}: ScheduleViewTabProps) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [showHistory, setShowHistory] = useShowScheduleHistory();
  const [filter, setFilter] = useState("");
  const deferredFilter = useDeferredValue(filter);
  /** Tailwind `lg`: sidebar visible; sheet only below this width. */
  const isWidePickerLayout = useMediaQuery("(min-width: 1024px)");

  const selectedSlotInfo = findSelectedSlotInfo(
    teamPositionGroups,
    selectedTeam,
    selectedPosition
  );

  const hasSlots = !!teamPositionGroups && teamPositionGroups.length > 0;
  const selectedSlotUsesCustomPosition =
    selectedSlotInfo?.position.source === "plan_member" ||
    selectedSlotInfo?.position.source === "custom";
  const notificationStates = useMemo(
    () =>
      getPositionNotificationStates(
        teamPositionGroups,
        selectedTeam,
        selectedPosition
      ),
    [teamPositionGroups, selectedTeam, selectedPosition]
  );

  const hasSelectedPosition =
    selectedPosition !== null && selectedPosition !== "";

  const handleSelectSlot = (slot: SlotRef) => {
    // Switching from the phone sheet replaces the slot so Back still returns to the list.
    onSelectSlot(slot, {
      replace: !isWidePickerLayout && hasSelectedPosition,
    });
    if (!isWidePickerLayout) {
      setPickerOpen(false);
    }
  };

  const people = candidateList?.people;
  const settled = candidateList?.complete ?? true;
  const { onSlot, candidates, exceptions } = useMemo(
    () => partitionPeopleForRecommendationStrip(people ?? [], { settled }),
    [people, settled]
  );

  const teamTiredness = useMemo(
    () => summarizeTeamTiredness(people ?? []),
    [people]
  );
  const filteredCandidates = useNameFilter(candidates, deferredFilter);
  const filteredExceptions = useNameFilter(exceptions, deferredFilter);

  const positionList = ({ reorderable }: { reorderable: boolean }) => (
    <ScrollArea className="min-h-0 flex-1">
      <div className="flex flex-col gap-3 p-px md:pb-4">
        {rosterAction}
        <TeamRoster
          layout="stack"
          personAction="select"
          dateKey={toPlanDateKey(planReferenceDate)}
          groups={teamPositionGroups ?? []}
          isLoading={teamPositionsLoading}
          serviceTypeId={selectedServiceTypeId}
          planId={selectedPlanId}
          collapsedTeams={collapsedTeams}
          onToggleTeam={onToggleTeam}
          selected={{ teamId: selectedTeam, positionId: selectedPosition }}
          onSelectPosition={handleSelectSlot}
          getSlotIntentProps={getSlotIntentProps}
          onAddPosition={onAddPosition}
          reorderable={reorderable}
        />
      </div>
    </ScrollArea>
  );

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col gap-3 sm:gap-4 lg:h-full lg:flex-row">
      <aside
        className="-ml-px hidden min-h-0 w-[min(22rem,34vw)] shrink-0 flex-col lg:flex lg:h-full lg:max-h-full lg:self-stretch"
        aria-label="Positions"
      >
        {positionList({ reorderable: true })}
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 sm:gap-4 lg:h-full">
        {hasSelectedPosition ? (
          <>
            <SelectedPositionHeader
              slotControls={
                selectedSlotInfo &&
                selectedServiceTypeId !== null &&
                selectedPlanId !== null ? (
                  <NeededSlotsStepper
                    serviceTypeId={selectedServiceTypeId}
                    planId={selectedPlanId}
                    position={selectedSlotInfo.position}
                  />
                ) : null
              }
              info={selectedSlotInfo}
              tiredness={teamTiredness}
              showHistory={showHistory}
              onShowHistoryChange={setShowHistory}
              onOpenPicker={() => {
                setPickerOpen(true);
              }}
              onBack={onClearSlot}
              hasSlots={hasSlots}
              teamPositionsLoading={teamPositionsLoading}
              filter={filter}
              onFilterChange={setFilter}
            />

            <PageScrollArea besidePane>
              <SchedulePeopleList
                groups={teamPositionGroups}
                onSelectSlot={handleSelectSlot}
                getSlotIntentProps={getSlotIntentProps}
                showHistory={showHistory}
                candidateList={candidateList}
                selectedSlotUsesCustomPosition={selectedSlotUsesCustomPosition}
                position={selectedSlotInfo?.position ?? null}
                notificationStates={notificationStates}
                onSlot={onSlot}
                candidates={filteredCandidates}
                exceptions={filteredExceptions}
                filter={deferredFilter.trim()}
                selectedServiceTypeId={selectedServiceTypeId}
                selectedPlanId={selectedPlanId}
                planReferenceDate={planReferenceDate}
                selectedTeam={selectedTeam}
                selectedPosition={selectedPosition}
                teamName={selectedSlotInfo?.teamName}
                positionName={selectedSlotInfo?.positionName}
                onScheduleSuccess={onScheduleSuccess}
                onScheduleError={onScheduleError}
              />
            </PageScrollArea>
          </>
        ) : (
          <>
            <section
              aria-label="Positions"
              className="flex min-h-0 flex-1 flex-col lg:hidden"
            >
              {positionList({ reorderable: false })}
            </section>
            {/* Wide layouts open the first position as soon as positions load. */}
            <div className="max-lg:hidden">
              <CandidateListSkeleton />
            </div>
          </>
        )}
      </div>

      <Drawer
        open={pickerOpen && !isWidePickerLayout && hasSelectedPosition}
        onOpenChange={setPickerOpen}
        showSwipeHandle
      >
        <DrawerContent className="h-[min(40rem,calc(100dvh-5rem))] lg:hidden">
          <DrawerHeader>
            <DrawerTitle>Positions</DrawerTitle>
            <DrawerDescription className="sr-only">
              Choose a team position for this plan.
            </DrawerDescription>
          </DrawerHeader>
          <div className="flex min-h-0 flex-1 flex-col px-4 pt-4">
            {positionList({ reorderable: false })}
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
};

export const ScheduleViewTab = (props: ScheduleViewTabProps) => {
  const { selectedPosition, teamPositionGroups, teamPositionsLoading } = props;
  const hasPosition = selectedPosition !== null && selectedPosition !== "";
  if (
    !teamPositionsLoading &&
    !hasPosition &&
    (teamPositionGroups ?? []).length === 0
  ) {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-3 pt-1">
        {props.rosterAction}
        <NoPositions>
          <AddTeamButton
            serviceTypeId={props.selectedServiceTypeId}
            groups={teamPositionGroups ?? []}
            onAddPosition={props.onAddPosition}
            onSelectPosition={props.onSelectSlot}
          />
        </NoPositions>
      </div>
    );
  }
  return (
    <ScheduleViewContent
      key={`${props.selectedTeam}:${props.selectedPosition}`}
      {...props}
    />
  );
};
