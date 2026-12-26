import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { groupPlansByMonthAndDay } from "@pcobooster/planning-center-models/service-plans";
import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import { Stack, useRouter } from "expo-router";
import type { ReactNode } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";

import { accountHeaderItem } from "../../app-shell/account-button";
import { useIsOnline, usePullToRefresh } from "../../app-shell/connection";
import { searchHint } from "../../app-shell/search-hint";
import { useSession } from "../../app-shell/session";
import { EmptyState } from "../../components/empty-state";
import { InfoBanner } from "../../components/info-banner";
import { LoadingOrOffline, OfflineNotice } from "../../components/offline";
import { PillButton } from "../../components/pill-button";
import { PinnedHeader } from "../../components/pinned-header";
import { ProgressCapsule } from "../../components/progress-capsule";
import { colors } from "../../design/colors";
import { Spacing } from "../../design/metrics";
import { useClock, useOrgTimeZone } from "../../lib/environment";
import { useRequestsToAnswer } from "../my-schedule/use-my-schedule";
import { newPlanHref } from "../new-plan/reads";
import { useEditableServiceTypes } from "../new-plan/use-editable-service-types";
import { DEFAULT_WINDOW, visibleRows } from "./agenda";
import {
  AgendaFilterSummary,
  AgendaWindowFooter,
} from "./agenda-filter-summary";
import { AgendaMonthCard, AgendaMonthHeading } from "./agenda-month-section";
import { ServicesAgendaSkeleton } from "./services-agenda-skeleton";
import { servicesFilterItem } from "./services-filter-menu";
import { ShortcutsCard } from "./shortcuts-card";
import { useServicesAgenda } from "./use-services-agenda";
import type { ServicesAgenda } from "./use-services-agenda";
import { useWeekStaffing } from "./use-week-staffing";

const styles = StyleSheet.create({
  banners: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  content: { paddingBottom: Spacing.xxxl },
  empty: { paddingTop: Spacing.huge },
  loadingMore: {
    left: Spacing.lg,
    position: "absolute",
    right: Spacing.lg,
    top: 0,
  },
  shortcuts: { paddingTop: Spacing.sm },
  scroll: { backgroundColor: colors.surfaceCanvas },
});

/** The empty state when the window and search leave nothing. */
const EmptyResults = ({ agenda }: { agenda: ServicesAgenda }) => {
  const isSearching = agenda.searchText.trim() !== "";
  if (agenda.window === "recent" && !isSearching) {
    return (
      <EmptyState
        actions={
          <PillButton
            kind="secondary"
            onPress={() => {
              agenda.setWindow(DEFAULT_WINDOW);
            }}
            title="Show upcoming plans"
          />
        }
        artwork="recentlyPlayed"
        description="Past plans of the selected service types appear here."
        title="No recent plans"
      />
    );
  }
  return (
    <EmptyState
      actions={
        agenda.hasActiveFilters || isSearching ? (
          <PillButton
            kind="secondary"
            onPress={() => {
              agenda.resetFilters();
            }}
            title="Reset filters"
          />
        ) : undefined
      }
      artwork="search"
      description="Adjust the search, service type, or date window."
      title="No matching plans"
    />
  );
};

/** What stands in for the agenda when there is nothing to list yet, or null to list it. */
const agendaPlaceholder = (
  agenda: ServicesAgenda,
  rows: readonly ServicePlanRow[]
): ReactNode => {
  const { serviceTypes } = agenda;
  if (!serviceTypes.isLoaded && serviceTypes.errorMessage !== null) {
    return (
      <EmptyState
        actions={
          <PillButton
            kind="secondary"
            onPress={() => {
              serviceTypes.retry();
            }}
            title="Try again"
          />
        }
        artwork="alert"
        description={serviceTypes.errorMessage}
        title="Couldn’t load service types"
      />
    );
  }
  if (!agenda.isLoaded || (agenda.isLoadingRecent && rows.length === 0)) {
    return (
      <LoadingOrOffline>
        <ServicesAgendaSkeleton />
      </LoadingOrOffline>
    );
  }
  if (serviceTypes.all.length === 0) {
    return (
      <EmptyState
        artwork="services"
        description="Service types you can see in Planning Center appear here."
        title="No service types"
      />
    );
  }
  if (agenda.selectedIds.size === 0) {
    return (
      <EmptyState
        actions={
          <PillButton
            kind="secondary"
            onPress={() => {
              agenda.selectAllServiceTypes();
            }}
            title="Show all service types"
          />
        }
        artwork="services"
        description="Choose which service types the agenda shows."
        title="No service types selected"
      />
    );
  }
  return rows.length === 0 ? <EmptyResults agenda={agenda} /> : null;
};

/**
 * The Services tab root (the web's `/services`): what waits for the person and the way to Weeks,
 * then plans grouped by organization month and day under pinned month headings, with a dot on
 * the ones they serve in. Search matches service types, titles, series, and dates; the filter
 * picks the window and the service types. Pull to refresh.
 */
export const ServicesHome = () => {
  const agenda = useServicesAgenda();
  const router = useRouter();
  const { isDemo } = useSession();
  const toAnswer = useRequestsToAnswer(!isDemo);
  const timeZone = useOrgTimeZone();
  const now = useClock().now();
  const editable = useEditableServiceTypes(agenda.serviceTypes.all);
  const newPlanType =
    editable.find(({ id }) => agenda.selectedIds.has(id)) ?? editable[0];
  const weekPlanIds = useWeekStaffing(agenda.upcomingRows);
  const pull = usePullToRefresh(agenda.refresh);
  const online = useIsOnline();

  const rows = visibleRows({
    upcoming: agenda.upcomingRows,
    recent: agenda.recentRows,
    window: agenda.window,
    searchText: agenda.searchText,
    timeZone,
    now,
  });
  const open = (row: ServicePlanRow) => {
    router.push(`/services/${row.serviceTypeId}/plans/${row.planId}`);
  };

  const showsShortcuts =
    agenda.window !== "recent" &&
    agenda.searchText.trim() === "" &&
    agenda.serviceTypes.isLoaded &&
    // With nothing saved and no connection, the message below stands for the whole screen.
    (agenda.isLoaded || online);
  const placeholder = agendaPlaceholder(agenda, rows);

  // Children of the scroll view; month headings pin as in the Swift agenda.
  const children: ReactNode[] = [];
  const stickyIndices: number[] = [];
  if (agenda.isLoaded) {
    children.push(<OfflineNotice key="offline" savedAt={agenda.savedAt} />);
  }
  if (agenda.failures.length > 0 && agenda.serviceTypes.isLoaded) {
    children.push(
      <View key="failures" style={styles.banners}>
        {agenda.failures.map((failure) => (
          <InfoBanner
            action={
              <PillButton
                kind="outline"
                onPress={() => {
                  failure.retry();
                }}
                size="small"
                title="Retry"
              />
            }
            key={failure.id}
            message={failure.title}
            tone="destructive"
          />
        ))}
      </View>
    );
  }
  if (agenda.hasActiveFilters && agenda.serviceTypes.isLoaded) {
    children.push(<AgendaFilterSummary agenda={agenda} key="summary" />);
  }
  if (showsShortcuts) {
    children.push(
      <View key="shortcuts" style={styles.shortcuts}>
        <ShortcutsCard
          mySchedule={isDemo ? null : { toAnswer: toAnswer.count }}
          weeksServiceTypeId={
            agenda.serviceTypes.all.find(({ id }) => agenda.selectedIds.has(id))
              ?.id
          }
        />
      </View>
    );
  }
  if (placeholder === null) {
    const todayKey = formatCalendarDayInTimeZone(now, timeZone);
    for (const month of groupPlansByMonthAndDay(rows, timeZone)) {
      stickyIndices.push(children.length);
      children.push(
        <AgendaMonthHeading
          key={`heading-${month.heading}`}
          title={month.heading}
        />,
        <AgendaMonthCard
          key={`month-${month.heading}`}
          month={month}
          myPlanIds={agenda.myPlanIds}
          plansToAnswer={toAnswer.planIds}
          onOpen={open}
          todayKey={todayKey}
          weekPlanIds={weekPlanIds}
        />
      );
    }
    children.push(<AgendaWindowFooter agenda={agenda} key="footer" />);
  } else {
    children.push(
      <View key="placeholder" style={agenda.isLoaded ? styles.empty : null}>
        {placeholder}
      </View>
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          headerSearchBarOptions: {
            placeholder: searchHint(
              "Search plans",
              "Search plans, series, or dates"
            ),
            hideWhenScrolling: true,
            onChangeText: (event) => {
              agenda.setSearchText(event.nativeEvent.text);
            },
            onCancelButtonPress: () => {
              agenda.setSearchText("");
            },
          },
          unstable_headerRightItems: () => [
            accountHeaderItem(),
            ...(newPlanType === undefined
              ? []
              : [
                  {
                    type: "button" as const,
                    label: "New plan",
                    accessibilityLabel: "New plan",
                    icon: { type: "sfSymbol" as const, name: "plus" as const },
                    onPress: () => {
                      router.push(newPlanHref(newPlanType.id));
                    },
                  },
                ]),
            servicesFilterItem(agenda),
          ],
        }}
      />
      <ScrollView
        StickyHeaderComponent={PinnedHeader}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        refreshControl={<RefreshControl {...pull} />}
        stickyHeaderIndices={stickyIndices}
        style={styles.scroll}
        testID="services-agenda"
      >
        {children}
      </ScrollView>
      {agenda.isLoadingMore ? (
        <View pointerEvents="none" style={styles.loadingMore}>
          <ProgressCapsule label="Loading plans" thickness={3} value={null} />
        </View>
      ) : null}
    </>
  );
};
