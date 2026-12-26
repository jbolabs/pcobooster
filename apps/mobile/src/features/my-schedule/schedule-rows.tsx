import {
  formatCalendarDateLabel,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import { formatDaySpan } from "@pcobooster/planning-center-models/my-schedule";
import type { MyScheduleService } from "@pcobooster/planning-center-models/my-schedule";
import { formatTimeOfDay } from "@pcobooster/planning-center-models/plan-overview";
import { formatPlanDate } from "@pcobooster/planning-center-models/service-plans";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";

import { showActionSheet } from "../../components/action-sheet";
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

/** Fits "Wed, Sep 30" at the default text size. */
const DAY_WIDTH = 86;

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
  open: { alignItems: "baseline", flexDirection: "row", gap: Spacing.md },
  openFull: { flex: 1 },
  openStacked: {
    alignItems: "flex-start",
    flexDirection: "column",
    gap: Spacing.xxs,
  },
  pressed: { opacity: 0.6 },
  stacked: { alignItems: "flex-start", flexDirection: "column" },
  text: { flex: 1, gap: Spacing.xxs },
  textStacked: { gap: Spacing.xxs },
});

/** Gives each position its own row, to answer apart. */
const MoreButton = ({
  entry,
  isPending,
  onSeparate,
}: {
  entry: MyScheduleEntry;
  isPending: boolean;
  onSeparate: () => void;
}) => {
  const isAccessibilitySize = useIsAccessibilitySize();
  return (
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
      title={isAccessibilitySize ? "More" : `More for ${entry.serviceTypeName}`}
    />
  );
};

/** One service the person is on or asked to be on, answered in place for every position there. */
export const ScheduleEntryRow = ({
  service: entry,
  positions,
  isOnScreen,
  note,
  acceptsAlone,
  onOpen,
  onAccept,
  onDecline,
  onSeparate,
}: MyScheduleService<MyScheduleEntry> & {
  /** Its times are read once it is, one request for each plan. */
  isOnScreen: boolean;
  /** What else is on that day, when it matters to the answer. */
  note: string | null;
  /** The only request, so accepting it is the screen's main button. */
  acceptsAlone: boolean;
  onOpen: () => void;
  onAccept: () => void;
  onDecline: () => void;
  /** Gives each position its own row. */
  onSeparate: () => void;
}) => {
  const timeZone = useOrgTimeZone();
  const isAccessibilitySize = useIsAccessibilitySize();
  const { fontScale } = useWindowDimensions();
  const dayWidth = DAY_WIDTH * Math.max(1, fontScale);
  const today = formatCalendarDayInTimeZone(useClock().now(), timeZone);
  const day = formatCalendarDayInTimeZone(entry.sortDate, timeZone);
  const isPending = entry.status === "pending";
  // A request reads top to bottom, with room for its answer; what is coming up lines up its days.
  const isStacked = isPending || isAccessibilitySize;
  // Beside the text the buttons line up with it; under it they need the row's whole width.
  const inset = isStacked ? 0 : dayWidth + Spacing.md;
  // A second button beside the text would squeeze it.
  const actionsBelow = isPending || isAccessibilitySize || positions.length > 1;
  const decline = (
    <PillButton
      kind="plain"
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
      <MoreButton entry={entry} isPending={isPending} onSeparate={onSeparate} />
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
              isStacked ? styles.openStacked : null,
              pressed ? styles.pressed : null,
            ]}
          >
            <AppText
              color={
                day === today ? colors.statusInfoText : colors.inkSecondary
              }
              font="rowDetail"
              style={isStacked ? null : { width: dayWidth }}
              tabular
            >
              {formatCalendarDateLabel(
                entry.sortDate,
                timeZone,
                "weekdayMonthDay"
              )}
            </AppText>
            <View style={isStacked ? styles.textStacked : styles.text}>
              <AppText font="rowTitle">{entry.serviceTypeName}</AppText>
              {assignments.map((assignment) => (
                <AppText
                  color={colors.inkSecondary}
                  font="rowDetail"
                  key={assignment}
                >
                  {assignment}
                </AppText>
              ))}
              {times === "" ? null : (
                <AppText color={colors.inkSecondary} font="rowDetail" tabular>
                  {times}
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
        <View style={[styles.actions, { paddingLeft: inset }]}>
          {isPending ? (
            <PillButton
              kind={acceptsAlone ? "primary" : "secondary"}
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
        <AppText font="rowTitle" tabular>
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
          kind="plain"
          onPress={onUnblock}
          size="small"
          testID={myScheduleTestIds.unblock(blockout.id)}
          title="Unblock"
        />
      )}
    </View>
  );
};
