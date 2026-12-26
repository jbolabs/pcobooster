import { Stack } from "expo-router";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";

import { accountHeaderItem } from "../../app-shell/account-button";
import { usePullToRefresh } from "../../app-shell/connection";
import { useFeatures } from "../../app-shell/features";
import {
  besideDetailOptions,
  largeTitleOptions,
} from "../../app-shell/large-title-options";
import { listPaneStyle } from "../../app-shell/list-pane-style";
import { searchHint } from "../../app-shell/search-hint";
import {
  NothingSelected,
  TwoPane,
  useTwoPanes,
} from "../../app-shell/two-pane";
import { CardHeader } from "../../components/card-header";
import { EmptyState } from "../../components/empty-state";
import { InfoBanner } from "../../components/info-banner";
import { LoadingOrOffline, OfflineNotice } from "../../components/offline";
import { PillButton } from "../../components/pill-button";
import { ProgressCapsule } from "../../components/progress-capsule";
import { SkeletonRow } from "../../components/skeleton";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Spacing } from "../../design/metrics";
import { CoverageView } from "./coverage-view";
import {
  describeCoverage,
  describeDayCount,
  describeProgress,
  peopleCount,
  sampleFooter,
  scheduledDays,
  searchFooter,
  sortRows,
} from "./dashboard";
import type { PeopleRow } from "./dashboard";
import { NewVolunteers } from "./new-volunteers";
import { peopleMenuItem } from "./people-menu";
import { PersonListRow } from "./people-row";
import { describeCommitment, formatMonthDay } from "./person-detail";
import { PersonPane } from "./person-screen";
import { PersonSelection } from "./person-selection";
import { peopleTestIds } from "./routes";
import { describeHealth, needsAttention } from "./team-health";
import type { PersonSignal } from "./team-health";
import { usePeopleDashboard } from "./use-people-dashboard";
import type { PeopleDashboardModel } from "./use-people-dashboard";

const SKELETON_KEYS = ["a", "b", "c", "d", "e", "f"] as const;
const NO_SIGNALS: readonly PersonSignal[] = [];

const styles = StyleSheet.create({
  card: { marginHorizontal: Spacing.lg },
  content: {
    gap: Spacing.lg,
    paddingBottom: Spacing.xxxl,
    paddingTop: Spacing.sm,
  },
  empty: { paddingTop: Spacing.huge },
  footer: {
    alignItems: "flex-start",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  header: { paddingHorizontal: Spacing.lg },
  summary: { gap: Spacing.xs, paddingHorizontal: Spacing.xxxl },
});

/** Rows inside a card; each row after the first draws its own inset hairline. */
const RowStack = ({ children }: { children: ReactNode }) => (
  <SurfaceCard padding="none" style={styles.card}>
    {children}
  </SurfaceCard>
);

/** A footer under a list: what it covers and a way to load more. */
const ListFooter = ({
  text,
  actionTitle,
  onAction,
  testID,
}: {
  text: string | null;
  actionTitle: string;
  onAction: (() => void) | null;
  testID: string;
}) =>
  text === null && onAction === null ? null : (
    <View style={styles.footer}>
      {text === null ? null : (
        <AppText color={colors.inkSecondary} font="meta" tabular>
          {text}
        </AppText>
      )}
      {onAction === null ? null : (
        <PillButton
          kind="outline"
          onPress={onAction}
          size="small"
          testID={testID}
          title={actionTitle}
        />
      )}
    </View>
  );

/** Who serves when in the month: each scheduled day, its counts, and its people. */
const MonthDays = ({
  model,
  rows,
}: {
  model: PeopleDashboardModel;
  rows: readonly PeopleRow[];
}) => {
  const { dashboard } = model;
  if (dashboard === undefined) {
    return null;
  }
  const members = rows.flatMap((row) =>
    row.member === null ? [] : [row.member]
  );
  const days = scheduledDays(members);
  if (days.length === 0) {
    return (
      <EmptyState
        artwork="calendarDay"
        description={`No one loaded so far is scheduled in ${dashboard.month.label}.`}
        title="Nothing scheduled"
      />
    );
  }
  const rowById = new Map(rows.map((row) => [row.person.id, row]));
  return (
    <>
      {days.map(({ count, people }) => (
        <RowStack key={count.day}>
          <CardHeader
            summary={describeDayCount(count)}
            title={formatMonthDay(dashboard.month, count.day)}
          />
          {people.flatMap(({ person, entry }, index) => {
            const row = rowById.get(person.id);
            return row === undefined
              ? []
              : [
                  <PersonListRow
                    detail={describeCommitment(entry)}
                    key={person.id}
                    row={row}
                    separated={index > 0}
                    signals={model.scopeSignals.get(person.id) ?? NO_SIGNALS}
                  />,
                ];
          })}
        </RowStack>
      ))}
    </>
  );
};

/** Loading schedules with a meter, or a retry when some failed. */
const ActivityProgress = ({ model }: { model: PeopleDashboardModel }) => {
  const coverage = model.dashboard?.coverage;
  const progress = describeProgress(
    coverage,
    model.isLoadingActivity,
    model.failedBatchCount
  );
  if (progress === null) {
    return null;
  }
  if (progress.kind === "failed") {
    return (
      <View style={styles.header}>
        <InfoBanner
          action={
            <PillButton
              kind="outline"
              onPress={() => {
                void model.retryFailed();
              }}
              size="small"
              testID={peopleTestIds.retrySchedules}
              title="Retry"
            />
          }
          message={progress.text}
          tone="destructive"
        />
      </View>
    );
  }
  return (
    <View style={styles.summary}>
      <AppText color={colors.inkSecondary} font="meta" tabular>
        {progress.text}
      </AppText>
      {coverage !== undefined &&
      coverage.samplePeopleCount > 0 &&
      coverage.loadedPeopleCount < coverage.samplePeopleCount ? (
        <ProgressCapsule
          completed={coverage.loadedPeopleCount}
          label="Loading schedules"
          total={coverage.samplePeopleCount}
        />
      ) : (
        <ProgressCapsule label="Loading schedules" value={null} />
      )}
    </View>
  );
};

/** How the scope is serving, with how much of it has loaded; the list's header names the scope. */
const Summary = ({ model }: { model: PeopleDashboardModel }) => {
  const { dashboard, health } = model;
  if (dashboard === undefined) {
    return null;
  }
  const coverage = describeCoverage(dashboard.coverage, model.isLoadingSample);
  const hasHealth = health !== undefined && health.memberCount > 0;
  if (!hasHealth && coverage === null) {
    return null;
  }
  return (
    <View accessible style={styles.summary}>
      {hasHealth ? (
        <AppText color={colors.ink} font="rowDetail">
          {describeHealth(health)}
        </AppText>
      ) : null}
      {coverage === null ? null : (
        <AppText color={colors.inkSecondary} font="meta" tabular>
          {coverage}
        </AppText>
      )}
    </View>
  );
};

/** The rows the list shows: search matches or the sample, filtered and sorted. */
const visibleRows = (model: PeopleDashboardModel): readonly PeopleRow[] => {
  const rows = model.isSearching
    ? model.searchRows
    : (model.dashboard?.sampleRows ?? []);
  const shown =
    model.show === "attention"
      ? rows.filter((row) =>
          needsAttention(model.scopeSignals.get(row.person.id))
        )
      : rows;
  return sortRows(shown, model.sort);
};

const emptyCopy = (model: PeopleDashboardModel) => {
  if (model.isSearching) {
    return {
      title: "No matches",
      description:
        model.unrequestedMatchCount > 0
          ? "Some people haven’t loaded yet."
          : "No one in these teams matches this search.",
    };
  }
  if (model.show === "attention") {
    return {
      title: "Nothing needs attention",
      description: model.isLoadingSample
        ? "No one so far. Schedules are still loading."
        : "No one loaded has a reply waiting, a check-in, or an open spot.",
    };
  }
  return { title: "No one here", description: "No one is on these teams." };
};

/** The list, the month, or what stands in for them. */
const Content = ({ model }: { model: PeopleDashboardModel }) => {
  if (model.rosterErrorMessage !== null) {
    return (
      <View style={styles.empty}>
        <EmptyState
          actions={
            <PillButton
              disabled={model.isRetryingRoster}
              kind="secondary"
              onPress={() => {
                void model.retryRoster();
              }}
              testID={peopleTestIds.retryRoster}
              title={model.isRetryingRoster ? "Retrying…" : "Retry"}
            />
          }
          artwork="alert"
          description={model.rosterErrorMessage}
          title="Couldn’t load your teams"
        />
      </View>
    );
  }
  if (model.dashboard === undefined) {
    return (
      <LoadingOrOffline>
        <SurfaceCard padding="none" style={styles.card}>
          {SKELETON_KEYS.map((key) => (
            <SkeletonRow key={key} />
          ))}
        </SurfaceCard>
      </LoadingOrOffline>
    );
  }
  const rows = visibleRows(model);
  const footer = model.isSearching ? (
    <ListFooter
      actionTitle="Load more matches"
      onAction={model.unrequestedMatchCount > 0 ? model.loadMoreMatches : null}
      testID={peopleTestIds.loadMatches}
      text={searchFooter(model.searchRows.length, model.unrequestedMatchCount)}
    />
  ) : (
    <ListFooter
      actionTitle="Load more"
      onAction={model.canLoadMore ? model.loadMore : null}
      testID={peopleTestIds.loadMore}
      text={sampleFooter(model.dashboard.coverage)}
    />
  );
  if (model.view === "coverage") {
    return (
      <>
        <CoverageView dashboard={model.dashboard} model={model} />
        {model.isSearching ? null : footer}
      </>
    );
  }
  if (rows.length === 0) {
    const copy = emptyCopy(model);
    return (
      <>
        <EmptyState
          artwork="people"
          description={copy.description}
          title={copy.title}
        />
        {footer}
      </>
    );
  }
  if (model.view === "month") {
    return (
      <>
        <MonthDays model={model} rows={rows} />
        {footer}
      </>
    );
  }
  const showsNew = !model.isSearching && model.show === "everyone";
  return (
    <>
      {showsNew ? <NewVolunteers entries={model.newVolunteers} /> : null}
      <RowStack>
        <CardHeader
          accessory={
            <AppText color={colors.inkSecondary} font="subheadline">
              Tiredness
            </AppText>
          }
          summary={
            model.isSearching
              ? String(rows.length)
              : peopleCount(model.dashboard.coverage.scopePeopleCount)
          }
          title={model.isSearching ? "Matching people" : model.scopeLabel}
        />
        {rows.map((row, index) => (
          <PersonListRow
            key={row.person.id}
            row={row}
            separated={index > 0}
            signals={model.scopeSignals.get(row.person.id) ?? NO_SIGNALS}
          />
        ))}
      </RowStack>
      {footer}
    </>
  );
};

/**
 * The People tab root (Swift `PeopleHomeView`, the web's `/people`), shown with the `people`
 * flag: the teams in scope, how they are serving, and everyone in them, or who serves on each
 * day of the month. Search matches names, teams, and roles; the menu picks the view, who to
 * show, the order, and the teams. Pull to refresh.
 */
export const PeopleHome = () => {
  const features = useFeatures();
  const model = usePeopleDashboard();
  const pull = usePullToRefresh(model.refresh);
  const beside = useTwoPanes();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selection = useMemo(
    () => ({ beside, personId: selectedId, select: setSelectedId }),
    [beside, selectedId]
  );
  if (!features.isPending && !features.people) {
    return (
      <View style={styles.empty}>
        <EmptyState
          artwork="people"
          description="People isn’t turned on for this account."
          title="People"
        />
      </View>
    );
  }
  return (
    <>
      <Stack.Screen
        options={{
          // A title that collapsed with the list would move the detail beside it.
          ...(beside ? besideDetailOptions : largeTitleOptions),
          headerSearchBarOptions: {
            placeholder: searchHint(
              "Search people",
              "Search people, teams, or roles"
            ),
            hideWhenScrolling: true,
            onChangeText: (event) => {
              model.setSearchText(event.nativeEvent.text);
            },
            onCancelButtonPress: () => {
              model.setSearchText("");
            },
          },
          unstable_headerRightItems: () => [
            accountHeaderItem(),
            peopleMenuItem(model),
          ],
        }}
      />
      <PersonSelection value={selection}>
        <TwoPane
          detail={
            selectedId === null ? (
              <NothingSelected artwork="people" title="No one selected" />
            ) : (
              <PersonPane key={selectedId} personId={selectedId} />
            )
          }
          list={
            <ScrollView
              contentContainerStyle={styles.content}
              contentInsetAdjustmentBehavior="automatic"
              keyboardDismissMode="on-drag"
              refreshControl={<RefreshControl {...pull} />}
              style={listPaneStyle(beside)}
              testID={peopleTestIds.list}
            >
              {model.dashboard === undefined ? null : (
                <OfflineNotice savedAt={model.rosterSavedAt} />
              )}
              {model.rosterErrorMessage === null ? (
                <Summary model={model} />
              ) : null}
              <ActivityProgress model={model} />
              <Content model={model} />
            </ScrollView>
          }
        />
      </PersonSelection>
    </>
  );
};
