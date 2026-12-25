import {
  formatDayKey,
  formatMonthKey,
  monthDays,
  monthKeyOf,
  shiftMonth,
  spanCoversDay,
} from "@pcobooster/planning-center-models/my-schedule";
import type {
  DaySpan,
  MyScheduleStatus,
} from "@pcobooster/planning-center-models/my-schedule";
import { Pressable, StyleSheet, View } from "react-native";
import type { ColorValue } from "react-native";

import { PillButton } from "../../components/pill-button";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Metrics, Radius, Spacing } from "../../design/metrics";
import { toneColors } from "../../design/status";
import { myScheduleTestIds } from "./routes";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const DAYS_IN_WEEK = 7;
const PAST_OPACITY = 0.35;
/** Day numbers grow with Dynamic Type only as far as their cell allows. */
const MAX_DAY_FONT_SCALE = 1.4;

const styles = StyleSheet.create({
  day: {
    alignItems: "center",
    borderCurve: "continuous",
    borderRadius: Radius.control,
    flex: 1,
    justifyContent: "center",
    minHeight: Metrics.minimumTapTarget,
  },
  header: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.sm,
    paddingBottom: Spacing.sm,
  },
  title: { flex: 1 },
  week: { flexDirection: "row", gap: Spacing.xs, paddingBottom: Spacing.xs },
  weekday: { flex: 1, textAlign: "center" },
});

interface DayLook {
  readonly fill: ColorValue;
  readonly ink: ColorValue;
}

const dayLook = (
  status: MyScheduleStatus | undefined,
  isBlocked: boolean,
  isPicked: boolean
): DayLook => {
  if (isPicked) {
    return { fill: colors.inkFill, ink: colors.onInkFill };
  }
  if (status !== undefined) {
    const tone = toneColors[status];
    return { fill: tone.fill, ink: tone.text };
  }
  return isBlocked
    ? { fill: colors.surfaceMuted, ink: colors.inkTertiary }
    : { fill: "transparent", ink: colors.ink };
};

const dayLabel = (
  dayKey: string,
  status: MyScheduleStatus | undefined,
  isBlocked: boolean
): string =>
  [
    formatDayKey(dayKey),
    status === "confirmed" ? "serving" : null,
    status === "pending" ? "waiting for your answer" : null,
    isBlocked ? "blocked" : null,
  ]
    .filter((part) => part !== null)
    .join(", ");

const weeksOf = (month: string): (string | null)[][] => {
  const days = monthDays(month);
  const weeks: (string | null)[][] = [];
  for (let start = 0; start < days.length; start += DAYS_IN_WEEK) {
    const week = days.slice(start, start + DAYS_IN_WEEK);
    weeks.push([
      ...week,
      ...Array.from({ length: DAYS_IN_WEEK - week.length }, () => null),
    ]);
  }
  return weeks;
};

/** One month of the person's services and blocked days; tapping days picks a stretch to block. */
export const ScheduleMonth = ({
  month,
  onMonthChange,
  todayKey,
  statuses,
  blocked,
  picked,
  onPick,
}: {
  month: string;
  onMonthChange: (month: string) => void;
  todayKey: string;
  statuses: ReadonlyMap<string, MyScheduleStatus>;
  blocked: readonly DaySpan[];
  picked: DaySpan | null;
  onPick: (dayKey: string) => void;
}) => (
  <View>
    <View style={styles.header}>
      <View style={styles.title}>
        <AppText accessibilityRole="header" font="cardTitle">
          {formatMonthKey(month)}
        </AppText>
      </View>
      <PillButton
        disabled={month <= monthKeyOf(todayKey)}
        iconOnly
        kind="secondary"
        onPress={() => {
          onMonthChange(shiftMonth(month, -1));
        }}
        size="small"
        symbol="chevronLeft"
        title="Previous month"
      />
      <PillButton
        iconOnly
        kind="secondary"
        onPress={() => {
          onMonthChange(shiftMonth(month, 1));
        }}
        size="small"
        symbol="chevronRight"
        testID={myScheduleTestIds.monthNext}
        title="Next month"
      />
    </View>
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.week}
    >
      {WEEKDAYS.map((weekday) => (
        <AppText
          color={colors.inkSecondary}
          font="meta"
          key={weekday}
          maxFontSizeMultiplier={MAX_DAY_FONT_SCALE}
          style={styles.weekday}
        >
          {weekday}
        </AppText>
      ))}
    </View>
    {weeksOf(month).map((week, weekIndex) => (
      <View key={`${month}-${weekIndex}`} style={styles.week}>
        {week.map((dayKey, dayIndex) => {
          if (dayKey === null) {
            return <View key={`blank-${dayIndex}`} style={styles.day} />;
          }
          const status = statuses.get(dayKey);
          const isBlocked = blocked.some((span) => spanCoversDay(span, dayKey));
          const isPicked = picked !== null && spanCoversDay(picked, dayKey);
          const isPast = dayKey < todayKey;
          const look = dayLook(status, isBlocked, isPicked);
          return (
            <Pressable
              accessibilityLabel={dayLabel(dayKey, status, isBlocked)}
              accessibilityRole="button"
              accessibilityState={{ disabled: isPast, selected: isPicked }}
              disabled={isPast}
              key={dayKey}
              onPress={() => {
                onPick(dayKey);
              }}
              style={({ pressed }) => [
                styles.day,
                {
                  backgroundColor:
                    pressed && !isPicked ? colors.surfaceHighlight : look.fill,
                  opacity: isPast ? PAST_OPACITY : 1,
                },
              ]}
              testID={myScheduleTestIds.day(dayKey)}
            >
              <AppText
                color={look.ink}
                font="rowDetail"
                maxFontSizeMultiplier={MAX_DAY_FONT_SCALE}
                style={
                  isBlocked && !isPicked
                    ? { textDecorationLine: "line-through" }
                    : null
                }
                tabular
                weight={
                  status !== undefined || dayKey === todayKey
                    ? "semibold"
                    : "regular"
                }
              >
                {Number(dayKey.slice(8))}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    ))}
  </View>
);
