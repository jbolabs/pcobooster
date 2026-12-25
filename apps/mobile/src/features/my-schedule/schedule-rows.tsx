import {
  formatCalendarDateLabel,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import {
  formatDaySpan,
  monthKeyOf,
} from "@pcobooster/planning-center-models/my-schedule";
import { formatTimeOfDay } from "@pcobooster/planning-center-models/plan-overview";
import { formatPlanDate } from "@pcobooster/planning-center-models/service-plans";
import { Pressable, StyleSheet, View } from "react-native";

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

/** One service the person is on or asked to be on. Requests are answered in place. */
export const ScheduleEntryRow = ({
  entry,
  note,
  onOpen,
  onAccept,
  onDecline,
}: {
  entry: MyScheduleEntry;
  /** What else is on that day, when it matters to the answer. */
  note: string | null;
  onOpen: () => void;
  onAccept: () => void;
  onDecline: () => void;
}) => {
  const timeZone = useOrgTimeZone();
  const isAccessibilitySize = useIsAccessibilitySize();
  // Beside the text the buttons line up with it; large text needs the row's whole width.
  const inset = useDayColumnWidth() + Spacing.lg;
  const today = formatCalendarDayInTimeZone(useClock().now(), timeZone);
  const day = formatCalendarDayInTimeZone(entry.sortDate, timeZone);
  const isPending = entry.status === "pending";
  const decline = (
    <PillButton
      kind="secondary"
      onPress={onDecline}
      size={isPending ? "regular" : "small"}
      testID={myScheduleTestIds.decline(entry.id)}
      title="Decline"
    />
  );
  const times = entry.serviceTimes
    .map((time) => formatTimeOfDay(time, timeZone))
    .join(", ");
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
      <View style={styles.link}>
        <Pressable
          accessibilityHint="Opens the plan"
          accessibilityLabel={[
            entry.serviceTypeName,
            formatPlanDate(entry.sortDate, timeZone),
            times,
            entry.assignment,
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
          <View style={isAccessibilitySize ? styles.textStacked : styles.text}>
            <AppText font="rowTitleEmphasized">{entry.serviceTypeName}</AppText>
            {entry.assignment === "" ? null : (
              <AppText color={colors.inkSecondary} font="rowDetail">
                {entry.assignment}
              </AppText>
            )}
            {when === "" ? null : (
              <AppText color={colors.inkSecondary} font="rowDetail" tabular>
                {when}
              </AppText>
            )}
            {note === null ? null : (
              <AppText color={colors.statusPendingText} font="rowDetail">
                {note}
              </AppText>
            )}
          </View>
        </Pressable>
        {isPending || isAccessibilitySize ? null : decline}
      </View>
      {isPending || isAccessibilitySize ? (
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
