import type { ScheduleDay } from "@pcobooster/planning-center-models/schedule-days";
import { useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { BottomActionBar } from "../../components/bottom-action-bar";
import { AppText } from "../../design/app-text";
import { colors, tokenColor } from "../../design/colors";
import { toneColors } from "../../design/status";
import { dayEntries, dayLabel, nearestBusyDay } from "./presentation";

const styles = StyleSheet.create({
  bars: { flexDirection: "row", alignItems: "flex-end", height: 32 },
  column: {
    flex: 1,
    height: 32,
    alignItems: "center",
    justifyContent: "flex-end",
  },
  dates: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 4,
    height: 14,
  },
  sheet: { flex: 1, backgroundColor: colors.surfaceCanvas },
});
const barFill = (day: ScheduleDay) => {
  if (day.kind === "service") {
    return day.status === "confirmed"
      ? toneColors.confirmed.color
      : toneColors.pending.color;
  }
  return day.kind === "rehearsal"
    ? tokenColor("inkSecondary", 0.75)
    : tokenColor("ink", 0.12);
};

/** The dates under or over a timeline: every other week, or every week when `large`. */
export const DayDates = ({
  days,
  large = false,
}: {
  days: readonly ScheduleDay[];
  large?: boolean;
}) => {
  const [layoutWidth, setLayoutWidth] = useState(1);
  return (
    <View
      style={styles.dates}
      onLayout={(event) => {
        setLayoutWidth(event.nativeEvent.layout.width);
      }}
    >
      {days.map((day, index) =>
        day.offset % (large ? 7 : 14) === 0 ? (
          <AppText
            key={day.dayKey}
            style={{
              position: "absolute",
              width: 48,
              textAlign: "center",
              left:
                Math.min(
                  Math.max(((index + 0.5) / days.length) * layoutWidth, 18),
                  layoutWidth - 18
                ) - 24,
            }}
            font="caption2"
            numberOfLines={1}
            tabular
            weight={day.offset === 0 ? "semibold" : "regular"}
            color={
              day.offset === 0 ? colors.statusInfoText : colors.inkSecondary
            }
          >
            {dayLabel(day)}
          </AppText>
        ) : null
      )}
    </View>
  );
};

/**
 * Someone's days around this plan: a tall bar for a service, a shorter gray one for a
 * rehearsal, a faint tick for a free day, and a tinted column on the plan's day. Rows in a
 * list leave out the dates and share one `DayDates` above them, so the columns line up.
 */
export const DayBars = ({
  days,
  large = false,
  showsDates = true,
}: {
  days: readonly ScheduleDay[];
  large?: boolean;
  showsDates?: boolean;
}) => {
  const [inspected, setInspected] = useState<ScheduleDay | null>(null);
  const layoutWidth = useRef(1);
  const barArea = large ? 44 : 32;
  const barHeight = {
    service: large ? 36 : 28,
    rehearsal: large ? 20 : 16,
    free: 7,
  };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Schedule around this plan"
        accessibilityHint="Tap near a busy day to see their schedule"
        onLayout={(event) => {
          layoutWidth.current = event.nativeEvent.layout.width;
        }}
        onPress={(event) => {
          const index = Math.floor(
            (event.nativeEvent.locationX / layoutWidth.current) * days.length
          );
          setInspected(nearestBusyDay(days, index) ?? null);
        }}
      >
        <View style={[styles.bars, { height: barArea }]}>
          {days.map((day) => (
            <View key={day.dayKey} style={[styles.column, { height: barArea }]}>
              {day.offset === 0 ? (
                <View
                  style={{
                    position: "absolute",
                    width: large ? 13 : 12,
                    height: barArea,
                    backgroundColor: tokenColor("statusInfo", 0.12),
                  }}
                />
              ) : null}
              {day.offset !== 0 || day.kind !== "free" ? (
                <View
                  style={{
                    width: day.kind === "free" ? 1.5 : 5,
                    height: barHeight[day.kind],
                    borderRadius: 3,
                    marginBottom: 2,
                    backgroundColor: barFill(day),
                  }}
                />
              ) : null}
            </View>
          ))}
        </View>
        {showsDates ? <DayDates days={days} large={large} /> : null}
      </Pressable>
      <Modal
        visible={inspected !== null}
        presentationStyle="pageSheet"
        animationType="slide"
        onRequestClose={() => {
          setInspected(null);
        }}
      >
        <View style={styles.sheet}>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}>
            <AppText font="pageTitle">
              {inspected === null ? "" : dayLabel(inspected)}
            </AppText>
            {inspected === null
              ? null
              : dayEntries(inspected).map((item) => (
                  <View
                    key={`${item.planId}:${item.teamPositionName}:${item.timeType}`}
                    style={{ gap: 4 }}
                  >
                    <AppText font="rowTitleEmphasized">
                      {[item.teamName, item.teamPositionName]
                        .filter(Boolean)
                        .join(" - ")}
                    </AppText>
                    <AppText font="meta" color={colors.inkSecondary}>
                      {item.serviceTypeName} ·{" "}
                      {item.timeType === "rehearsal" ? "Rehearsal" : "Service"}{" "}
                      · {item.status === "C" ? "Confirmed" : "Pending"}
                    </AppText>
                  </View>
                ))}
          </ScrollView>
          <BottomActionBar
            actions={[
              {
                title: "Close",
                role: "secondary",
                onPress: () => {
                  setInspected(null);
                },
                testID: "assign-day-close",
              },
            ]}
          />
        </View>
      </Modal>
    </>
  );
};
