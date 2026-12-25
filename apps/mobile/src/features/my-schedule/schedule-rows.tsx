import {
  formatCalendarDateLabel,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import {
  formatDaySpan,
  monthKeyOf,
} from "@pcobooster/planning-center-models/my-schedule";
import type { MyScheduleService } from "@pcobooster/planning-center-models/my-schedule";
import { formatTimeOfDay } from "@pcobooster/planning-center-models/plan-overview";
import { formatPlanDate } from "@pcobooster/planning-center-models/service-plans";
import { Pressable, StyleSheet, View } from "react-native";

import { showActionSheet } from "../../components/action-sheet";
import { DayLabel, useDayColumnWidth } from "../../components/day-label";
import { PillButton } from "../../components/pill-button";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Metrics, Spacing } from "../../design/metrics";
import { useIsAccessibilitySize } from "../../design/use-accessibility-size";
import { useClock, useOrgTimeZone } from "../../lib/environment";
import type { MyScheduleEntry } from "./data";
import { myScheduleTestIds } from "./routes";
import type { MyScheduleModel } from "./use-my-schedule";
import { useRowTimes } from "./use-row-times";

const styles = StyleSheet.create({
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  blockout: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.md,
    minHeight: Metrics.minimumTapTarget + Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + 2,
  },
  entry: {
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  link: { alignItems: "center", flexDirection: "row", gap: Spacing.md },
  open: { alignItems: "baseline", flexDirection: "row", gap: Spacing.lg },
  openFull: { flex: 1 },
  openStacked: { flexDirection: "column", gap: Spacing.xs },
  pressed: { opacity: 0.6 },
  stacked: { alignItems: "flex-start", flexDirection: "column" },
  text: { flex: 1, gap: Spacing.xxs },
  textStacked: { gap: Spacing.xxs },
});

/** One service the person is on or asked to be on, answered in place for every position there. */
export const ScheduleEntryRow = ({
  service: entry,
  positions,
  isOnScreen,
  note,
  onOpen,
  onAccept,
  onDecline,
  onSeparate,
}: MyScheduleService<MyScheduleEntry> & {
  /** Its times are read once it is, one request for each plan. */
  isOnScreen: boolean;
  /** What else is on that day, when it matters to the answer. */
  note: string | null;
  onOpen: () => void;
  onAccept: () => void;
  onDecline: () => void;
  /** Gives each position its own row. */
  onSeparate: () => void;
}) => {
  const timeZone = useOrgTimeZone();
  const isAccessibilitySize = useIsAccessibilitySize();
  // Beside the text the buttons line up with it; large text needs the row's whole width.
  const inset = useDayColumnWidth() + Spacing.lg;
  const today = formatCalendarDayInTimeZone(useClock().now(), timeZone);
  const day = formatCalendarDayInTimeZone(entry.sortDate, timeZone);
  const isPending = entry.status === "pending";
  // A second button beside the text would squeeze it.
  const actionsBelow = isPending || isAccessibilitySize || positions.length > 1;
  const decline = (
    <PillButton
      kind="secondary"
      onPress={onDecline}
      size={isPending ? "regular" : "small"}
      testID={myScheduleTestIds.decline(entry.id)}
      title="Decline"
    />
  );
  const assignments = [
    ...new Set(
      positions.flatMap(({ assignment }) =>
        assignment === "" ? [] : [assignment]
      )
    ),
  ];
  const more =
    positions.length === 1 ? null : (
      <PillButton
        // The round button keeps its size as text grows, so large text gets a word.
        iconOnly={!isAccessibilitySize}
        kind="secondary"
        onPress={() => {
          showActionSheet(
            {
              cancelButtonIndex: 1,
              options: [
                isPending ? "Answer separately" : "Decline separately",
                "Cancel",
              ],
            },
            (index) => {
              if (index === 0) {
                onSeparate();
              }
            }
          );
        }}
        size={isPending ? "regular" : "small"}
        symbol={isAccessibilitySize ? undefined : "more"}
        testID={myScheduleTestIds.more(entry.id)}
        title={
          isAccessibilitySize ? "More" : `More for ${entry.serviceTypeName}`
        }
      />
    );
  const { services, lines } = useRowTimes(
    { service: entry, positions },
    isOnScreen
  );
  const times = services
    .map((time) => formatTimeOfDay(time, timeZone))
    .join(", ");
  const timeLines = lines.map(({ id, text, isNews }) => (
    // A space holds the line, so the row keeps its height as the time arrives.
    <AppText
      color={isNews ? colors.statusPendingText : colors.inkSecondary}
      font="rowDetail"
      key={id}
      tabular
    >
      {text ?? " "}
    </AppText>
  ));
  // The day column has no month, so a service in a later month names its date.
  const when = [
    monthKeyOf(day) === monthKeyOf(today)
      ? ""
      : formatCalendarDateLabel(entry.sortDate, timeZone, "monthDay"),
    times,
  ]
    .filter((part) => part !== "")
    .join(" · ");
  return (
    <View style={styles.entry}>
      <View style={styles.textStacked}>
        <View style={styles.link}>
          <Pressable
            accessibilityHint="Opens the plan"
            accessibilityLabel={[
              entry.serviceTypeName,
              formatPlanDate(entry.sortDate, timeZone),
              times,
              ...assignments,
              ...lines.map(({ text }) => text),
              note,
            ]
              .filter((part) => part !== null && part !== "")
              .join(", ")}
            accessibilityRole="button"
            onPress={onOpen}
            style={({ pressed }) => [
              styles.open,
              styles.openFull,
              isAccessibilitySize ? styles.openStacked : null,
              pressed ? styles.pressed : null,
            ]}
          >
            <DayLabel date={entry.sortDate} isToday={day === today} />
            <View
              style={isAccessibilitySize ? styles.textStacked : styles.text}
            >
              <AppText font="rowTitleEmphasized">
                {entry.serviceTypeName}
              </AppText>
              {assignments.map((assignment) => (
                <AppText
                  color={colors.inkSecondary}
                  font="rowDetail"
                  key={assignment}
                >
                  {assignment}
                </AppText>
              ))}
              {when === "" ? null : (
                <AppText color={colors.inkSecondary} font="rowDetail" tabular>
                  {when}
                </AppText>
              )}
              {actionsBelow ? timeLines : null}
              {note === null ? null : (
                <AppText color={colors.statusPendingText} font="rowDetail">
                  {note}
                </AppText>
              )}
            </View>
          </Pressable>
          {actionsBelow ? null : decline}
        </View>
        {/* Beside Decline a time would wrap; under it there is room for one line. */}
        {actionsBelow || lines.length === 0 ? null : (
          <View
            accessibilityElementsHidden
            style={[styles.textStacked, { paddingLeft: inset }]}
          >
            {timeLines}
          </View>
        )}
      </View>
      {actionsBelow ? (
        <View
          style={[
            styles.actions,
            { paddingLeft: isAccessibilitySize ? 0 : inset },
          ]}
        >
          {isPending ? (
            <PillButton
              onPress={onAccept}
              testID={myScheduleTestIds.accept(entry.id)}
              title="Accept"
            />
          ) : null}
          {decline}
          {more}
        </View>
      ) : null}
    </View>
  );
};

/** Days the person is away. Planning Center asks which repeats to remove, so those are edited there. */
export const BlockoutRow = ({
  blockout,
  onUnblock,
}: {
  blockout: MyScheduleModel["blockouts"][number];
  onUnblock: () => void;
}) => {
  const isAccessibilitySize = useIsAccessibilitySize();
  const { startsAt, endsAt, timeZone, allDay, repeats, reason } = blockout;
  const detail = [
    allDay
      ? ""
      : `${formatTimeOfDay(startsAt, timeZone)} to ${formatTimeOfDay(endsAt, timeZone)}`,
    repeats ? "Repeats" : "",
    reason,
  ]
    .filter((part) => part !== "")
    .join(" · ");
  return (
    <View
      style={[styles.blockout, isAccessibilitySize ? styles.stacked : null]}
    >
      <View
        accessible
        style={isAccessibilitySize ? styles.textStacked : styles.text}
      >
        <AppText font="rowTitleEmphasized" tabular>
          {formatDaySpan(blockout)}
        </AppText>
        {detail === "" ? null : (
          <AppText color={colors.inkSecondary} font="rowDetail" tabular>
            {detail}
          </AppText>
        )}
      </View>
      {repeats ? null : (
        <PillButton
          kind="secondary"
          onPress={onUnblock}
          size="small"
          testID={myScheduleTestIds.unblock(blockout.id)}
          title="Unblock"
        />
      )}
    </View>
  );
};
