import { buildScheduleDays } from "@pcobooster/planning-center-models/schedule-days";
import type { TeamTiredness } from "@pcobooster/planning-center-models/tiredness";
import type {
  PersonWithAvailability,
  TeamPosition,
} from "@pcobooster/planning-center-models/types";
import { useRouter } from "expo-router";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";

import { listPaneStyle } from "../../app-shell/list-pane-style";
import { failureMessage } from "../../app-shell/queries";
import { EmptyState } from "../../components/empty-state";
import { Glyph } from "../../components/glyph";
import { Hairline } from "../../components/hairline";
import { InfoBanner } from "../../components/info-banner";
import { PillButton } from "../../components/pill-button";
import { ProgressCapsule } from "../../components/progress-capsule";
import { SectionHeader } from "../../components/section-header";
import { SurfaceColorProvider } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Spacing } from "../../design/metrics";
import type { ScheduleStatus } from "../../design/status";
import { useAccessibilityTextSize } from "../../design/text-size";
import { ReadStatus } from "../plan/read-status";
import { filled } from "../plan/roster";
import { useOpenPlanningCenterPerson } from "../plan/roster-links";
import { CandidateMenu } from "./candidate-menu";
import { CandidatePreview } from "./candidate-preview";
import { CandidateRow } from "./candidate-row";
import { CandidateSwipe } from "./candidate-swipe";
import { DayDates } from "./day-bars";
import {
  candidatePresentation,
  emptyCandidatesMessage,
  openFacts,
  someoneElseDisabledReason,
} from "./presentation";
import { OffRosterRow, SlotStepper, SomeoneElseRow } from "./slot-rows";
import type { AssignModel } from "./use-assign-model";

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 32,
    gap: 12,
  },
  section: {
    backgroundColor: colors.surfaceCard,
    borderRadius: 26,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  header: {
    paddingHorizontal: 16,
    marginBottom: 10,
    minHeight: 32,
    justifyContent: "space-between",
    flexDirection: "row",
    // Wraps at the largest text sizes.
    flexWrap: "wrap",
    columnGap: 12,
    rowGap: 4,
    alignItems: "center",
  },
  /** At the largest text sizes, so what follows wraps under it. */
  ownRow: { width: "100%" },
  dates: { paddingHorizontal: 16, marginTop: -6, marginBottom: 6 },
  selected: { backgroundColor: colors.surfaceHighlight },
  error: {
    flexDirection: "row",
    gap: 6,
    paddingLeft: 68,
    paddingRight: 16,
    paddingBottom: 12,
  },
});

/** One candidate: swipe actions, the long-press menu and preview, the row, and its add error. */
const CandidateListRow = ({
  model,
  person,
  selected,
}: {
  model: AssignModel;
  person: PersonWithAvailability;
  selected: boolean;
}) => {
  const { slot, date, zone, canSchedule } = model;
  const router = useRouter();
  const openPlanningCenterPerson = useOpenPlanningCenterPerson();
  const presentation = candidatePresentation(person, slot, date, zone);
  const error = model.errors.get(person.id);
  const add = () => {
    model.add(person);
  };
  const details = () => {
    model.setSelected(person.id);
  };
  const setStatus = (status: ScheduleStatus) => {
    const scheduled = model.rosterPerson(person);
    if (scheduled !== undefined) {
      void model.editCandidate(scheduled, status);
    }
  };
  const remove = () => {
    model.unschedule(model.rosterPerson(person));
  };
  return (
    <>
      <CandidateSwipe
        id={person.id}
        canSchedule={canSchedule}
        canAdd={presentation.disabledReason === undefined}
        status={presentation.status}
        onAdd={add}
        onStatus={setStatus}
        onRemove={remove}
      >
        <CandidateMenu
          presentation={presentation}
          positionName={slot.position.name}
          canSchedule={canSchedule}
          showsPersonLink={model.features.data?.people === true}
          onAdd={add}
          onStatus={setStatus}
          onRemove={remove}
          onDetails={details}
          onViewPerson={() => {
            router.push(`/people/${person.id}`);
          }}
          onOpenPlanningCenter={() => {
            openPlanningCenterPerson(person.id);
          }}
          preview={
            <CandidatePreview
              person={person}
              presentation={presentation}
              positionName={slot.position.name}
              date={date}
              zone={zone}
            />
          }
        >
          <View style={selected ? styles.selected : null}>
            <CandidateRow
              selected={selected}
              person={person}
              presentation={presentation}
              songsDone={
                model.addable.includes(person)
                  ? model.songsDone.of(person.id)
                  : null
              }
              date={date}
              zone={zone}
              history={model.history}
              notNotified={model.notNotified(person.id)}
              canSchedule={canSchedule}
              busy={model.scheduling.has(person.id)}
              onDetails={details}
              onAdd={add}
              onStatus={() => {
                const scheduled = model.rosterPerson(person);
                if (scheduled === undefined) {
                  details();
                } else {
                  model.showStatus(scheduled);
                }
              }}
            />
          </View>
        </CandidateMenu>
      </CandidateSwipe>
      {error === undefined ? null : (
        <View style={styles.error}>
          <Glyph symbol="alert" size={13} color={colors.destructive} />
          <AppText font="meta" color={colors.destructive} style={{ flex: 1 }}>
            {error}
          </AppText>
        </View>
      )}
      <Hairline inset={Spacing.lg} />
    </>
  );
};

/** Under "Add someone": spots open here, counted as Lineup counts them, and who is worn out. */
const SlotFacts = ({
  position,
  tiredness: { tired, measured, wornOut },
}: {
  position: TeamPosition;
  tiredness: TeamTiredness;
}) => {
  const facts = openFacts(position);
  if (facts.length === 0 && tired === 0) {
    return null;
  }
  return (
    <AppText font="meta" tabular color={colors.inkSecondary}>
      {facts.join(" · ")}
      {facts.length > 0 && tired > 0 ? " · " : null}
      {tired === 0 ? null : (
        <AppText
          font="meta"
          color={wornOut ? colors.statusDeclinedText : colors.inkSecondary}
        >
          {`${tired} of ${measured} tired`}
        </AppText>
      )}
    </AppText>
  );
};

/**
 * The candidate list for the open position (Swift `AssignCandidateList`): Scheduled (on the
 * slot, then off-roster people; left out while empty), Add someone (ending with Someone else), and
 * Unavailable.
 */
export const AssignList = ({
  model,
  beside,
}: {
  model: AssignModel;
  /** Whether the person picked shows beside the list, with their row highlighted. */
  beside: boolean;
}) => {
  const { slot, candidates, canSchedule, refresh } = model;
  const filledCount = filled(slot.position);
  const isAccessibilitySize = useAccessibilityTextSize();
  const stepper = (
    <SlotStepper slot={slot} writer={model.writer} canSchedule={canSchedule} />
  );
  // Each section names the dates once; the rows' bars line up under them.
  const dates = model.history ? (
    <View style={styles.dates}>
      <DayDates days={buildScheduleDays([], model.date, model.zone)} />
    </View>
  ) : null;
  const handleScroll = ({
    nativeEvent: { contentOffset, contentSize, layoutMeasurement },
  }: NativeSyntheticEvent<NativeScrollEvent>) => {
    model.songsDone.readThrough(
      Math.min(
        1,
        (contentOffset.y + layoutMeasurement.height) / contentSize.height
      )
    );
  };
  const row = (person: PersonWithAvailability) => (
    <CandidateListRow
      key={person.id}
      model={model}
      person={person}
      selected={beside && model.detail?.id === person.id}
    />
  );
  return (
    <ScrollView
      testID="assign-screen"
      style={listPaneStyle(beside)}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={model.refreshing} onRefresh={refresh} />
      }
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      onMomentumScrollEnd={handleScroll}
      onScrollEndDrag={handleScroll}
    >
      {model.notice === null ? null : (
        <InfoBanner
          message={`${model.notice.title}. ${model.notice.message}`}
        />
      )}
      {candidates.showsProgress && candidates.progress !== undefined ? (
        <ProgressCapsule
          completed={
            candidates.progress.detailedCount +
            Number(candidates.progress.historyLoaded)
          }
          total={candidates.progress.candidateCount + 1}
          label="Loading history and availability"
        />
      ) : null}
      {candidates.failedParts > 0 ? (
        <InfoBanner
          tone="destructive"
          message="Some history or availability failed to load."
          action={
            <PillButton
              title="Retry"
              kind="outline"
              size="small"
              testID="assign-retry"
              onPress={() => {
                void candidates.retryFailed();
              }}
            />
          }
        />
      ) : null}
      {candidates.candidatesError === null ? (
        <>
          {filledCount === 0 ? null : (
            <View>
              <View style={styles.header}>
                <SectionHeader title="Scheduled" />
                {stepper}
              </View>
              {model.partition.onSlot.length === 0 ? null : dates}
              <SurfaceColorProvider value="surfaceCard">
                <View style={styles.section}>
                  {model.partition.onSlot.map(row)}
                  {model.offRoster.map((person) => (
                    <OffRosterRow
                      key={person.planPersonId}
                      person={person}
                      notNotified={model.notNotified(
                        person.personId ?? person.id
                      )}
                      onStatus={() => {
                        model.showStatus(model.assignmentFor(person));
                      }}
                    />
                  ))}
                </View>
              </SurfaceColorProvider>
            </View>
          )}
          <View>
            <View style={styles.header}>
              <View style={isAccessibilitySize ? styles.ownRow : { flex: 1 }}>
                <SectionHeader title="Add someone" />
                <SlotFacts
                  position={slot.position}
                  tiredness={model.tiredness}
                />
              </View>
              {filledCount === 0 ? stepper : null}
            </View>
            {dates}
            <SurfaceColorProvider value="surfaceCard">
              <View style={styles.section}>
                {candidates.loading ? (
                  <View style={{ padding: 24 }}>
                    <ReadStatus error={null} retry={refresh} />
                  </View>
                ) : (
                  model.addable.map(row)
                )}
                {!candidates.loading && model.addable.length === 0 ? (
                  <AppText
                    font="rowDetail"
                    color={colors.inkSecondary}
                    style={{ padding: 16 }}
                  >
                    {emptyCandidatesMessage(slot.position, model.filter)}
                  </AppText>
                ) : null}
                <SomeoneElseRow
                  disabledReason={someoneElseDisabledReason(
                    canSchedule,
                    model.canSearch
                  )}
                  onPress={() => {
                    model.setSearching(true);
                  }}
                />
              </View>
            </SurfaceColorProvider>
          </View>
          {model.unavailable.length === 0 ? null : (
            <View>
              <View style={[styles.header, { alignItems: "flex-end" }]}>
                <SectionHeader
                  title="Unavailable"
                  count={model.unavailable.length}
                />
              </View>
              {dates}
              <SurfaceColorProvider value="surfaceCard">
                <View style={styles.section}>{model.unavailable.map(row)}</View>
              </SurfaceColorProvider>
            </View>
          )}
        </>
      ) : (
        <EmptyState
          title="Couldn’t load people"
          artwork="alert"
          description={failureMessage(candidates.candidatesError)}
          actions={
            <PillButton
              title="Try again"
              kind="secondary"
              onPress={() => {
                void candidates.retryCandidates();
              }}
            />
          }
        />
      )}
    </ScrollView>
  );
};
