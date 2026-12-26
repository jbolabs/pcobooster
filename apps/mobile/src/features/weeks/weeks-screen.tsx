import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { unansweredPeople } from "@pcobooster/planning-center-models/people-to-check";
import { buildWeeksGrid } from "@pcobooster/planning-center-models/weeks-grid";
import type { WeeksGridTeam } from "@pcobooster/planning-center-models/weeks-grid";
import type { NativeStackHeaderItem } from "expo-router";
import { Stack } from "expo-router";
import {
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";

import { usePullToRefresh } from "../../app-shell/connection";
import { failureMessage } from "../../app-shell/queries";
import { EmptyState } from "../../components/empty-state";
import { pageTitleOptions } from "../../components/page-title-options";
import { PillButton } from "../../components/pill-button";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Metrics, Spacing } from "../../design/metrics";
import { useOrgTimeZone } from "../../lib/environment";
import { ReadStatus } from "../plan/read-status";
import { weeksTestIds } from "./routes";
import { useWeeks } from "./use-weeks";
import type { Week, WeeksModel } from "./use-weeks";
import { UnansweredLink } from "./weeks-link";
import { WEEK_COLUMN_WIDTH, WeeksTeam } from "./weeks-team";

/** A date has to stay inside its narrow column, so it grows less than the names do. */
const DATE_MAX_SCALE = 1.2;

/** The list’s first row, which stays at the top. */
const DATES = "dates";

const styles = StyleSheet.create({
  // Keeps the marks near the names on iPad.
  content: {
    alignSelf: "center",
    maxWidth: Metrics.readableWidth,
    paddingBottom: Spacing.xxxl,
    width: "100%",
  },
  date: { alignItems: "center", width: WEEK_COLUMN_WIDTH },
  dates: {
    backgroundColor: colors.surfaceCanvas,
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingBottom: Spacing.sm,
    paddingHorizontal: Spacing.xxxl,
    paddingTop: Spacing.sm,
  },
  empty: { flexGrow: 1, justifyContent: "center" },
  failure: { paddingBottom: Spacing.md, paddingHorizontal: Spacing.xxxl },
  status: { padding: Spacing.xxxl },
});

const serviceTypeMenu = (model: WeeksModel): NativeStackHeaderItem => ({
  type: "menu",
  label: "Service type",
  accessibilityLabel: "Choose the service type",
  icon: { type: "sfSymbol", name: "line.3.horizontal.decrease" },
  menu: {
    items: model.serviceTypes.map(({ id, name }) => ({
      type: "action" as const,
      label: name,
      state: id === model.serviceTypeId ? ("on" as const) : ("off" as const),
      onPress: () => {
        model.choose(id);
      },
    })),
  },
});

/** The weeks' dates, above the column each one heads. */
const Dates = ({ weeks }: { weeks: readonly Week[] }) => {
  const timeZone = useOrgTimeZone();
  return (
    <View style={styles.dates}>
      {weeks.map(({ plan, dateKey }) => {
        const date = new Date(dateKey);
        return (
          <View
            accessibilityLabel={formatCalendarDateLabel(
              date,
              timeZone,
              "weekdayMonthDay"
            )}
            accessible
            key={plan.id}
            style={styles.date}
          >
            <AppText
              color={colors.inkSecondary}
              font="caption2"
              maxFontSizeMultiplier={DATE_MAX_SCALE}
              numberOfLines={1}
            >
              {formatCalendarDateLabel(date, timeZone, "monthShort")}
            </AppText>
            <AppText
              font="subheadline"
              maxFontSizeMultiplier={DATE_MAX_SCALE}
              numberOfLines={1}
              tabular
              weight="semibold"
            >
              {formatCalendarDateLabel(date, timeZone, "dayOfMonth")}
            </AppText>
          </View>
        );
      })}
    </View>
  );
};

/** What stands in for the weeks when there are none to list, or null to list them. */
const weeksPlaceholder = (model: WeeksModel, teamCount: number) => {
  if (teamCount > 0 && !model.isPending) {
    return null;
  }
  if (model.error !== null) {
    return (
      <EmptyState
        actions={
          <PillButton
            kind="secondary"
            onPress={() => {
              void model.refresh();
            }}
            title="Try again"
          />
        }
        artwork="alert"
        description={failureMessage(model.error)}
        title="Weeks didn’t load"
      />
    );
  }
  if (model.isPending) {
    return (
      <View style={styles.status}>
        <ReadStatus error={null} />
      </View>
    );
  }
  return (
    <EmptyState
      artwork="services"
      description={
        model.weeks.length === 0
          ? "Plans with a date appear here."
          : "Teams appear here once they are on a plan."
      }
      title={model.weeks.length === 0 ? "No upcoming plans" : "No teams yet"}
    />
  );
};

/** Who serves over the next plans, person by person, so an uneven load shows. */
export const WeeksScreen = () => {
  const model = useWeeks();
  const pull = usePullToRefresh(model.refresh);
  const { serviceTypeId, serviceTypes, weeks } = model;
  const serviceType = serviceTypes.find(({ id }) => id === serviceTypeId);
  const teams = buildWeeksGrid(weeks.map(({ groups }) => groups));
  const rows: (typeof DATES | WeeksGridTeam)[] = [DATES, ...teams];
  const { asked } = unansweredPeople(
    weeks.map(({ plan, groups }) => ({ planId: plan.id, groups: groups ?? [] }))
  );
  const placeholder = weeksPlaceholder(model, teams.length);
  const refreshControl = <RefreshControl {...pull} />;
  return (
    <>
      <Stack.Screen
        options={{
          ...pageTitleOptions("Weeks", serviceType?.name),
          unstable_headerRightItems: () =>
            serviceTypes.length > 1 ? [serviceTypeMenu(model)] : [],
        }}
      />
      {placeholder === null ? (
        <FlatList
          ListHeaderComponent={
            <UnansweredLink
              count={asked.length}
              serviceTypeId={serviceTypeId}
            />
          }
          contentContainerStyle={styles.content}
          contentInsetAdjustmentBehavior="automatic"
          data={rows}
          // Who is away is read when a team's card is made, so make only what is near the screen.
          initialNumToRender={3}
          keyExtractor={(row) =>
            row === DATES ? "dates" : `${serviceTypeId}:${row.teamId}`
          }
          refreshControl={refreshControl}
          renderItem={({ item }) =>
            item === DATES ? (
              <Dates weeks={weeks} />
            ) : (
              <WeeksTeam
                serviceTypeId={serviceTypeId}
                teamId={item.teamId}
                teamName={item.teamName}
                weeks={weeks}
              />
            )
          }
          // The dates, counting the header above them.
          stickyHeaderIndices={[1]}
          testID={weeksTestIds.screen}
          windowSize={3}
        />
      ) : (
        <ScrollView
          contentContainerStyle={model.isPending ? null : styles.empty}
          contentInsetAdjustmentBehavior="automatic"
          refreshControl={refreshControl}
        >
          {placeholder}
        </ScrollView>
      )}
    </>
  );
};
