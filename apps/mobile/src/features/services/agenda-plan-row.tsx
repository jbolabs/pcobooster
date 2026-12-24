import {
  formatPlanDate,
  formatPlanDetail,
} from "@pcobooster/planning-center-models/service-plans";
import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";

import { DayLabel } from "../../components/day-label";
import { StatusDot } from "../../components/status-dot";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Metrics, Spacing } from "../../design/metrics";
import { toneColors } from "../../design/status";
import { useOrgTimeZone } from "../../lib/environment";
import { useStaffingNeed } from "./use-week-staffing";

/** Text sizes from here up are accessibility sizes (Swift `isAccessibilitySize`). */
const ACCESSIBILITY_FONT_SCALE = 1.6;
const styles = StyleSheet.create({
  row: {
    alignItems: "baseline",
    flexDirection: "row",
    gap: Spacing.lg,
    minHeight: Metrics.minimumTapTarget + Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + 2,
  },
  mark: { alignSelf: "center" },
  text: { flex: 1, gap: Spacing.xxs },
});

interface AgendaPlanRowProps {
  readonly row: ServicePlanRow;
  /** The day's first row carries the date; later rows keep its space. */
  readonly showsDay: boolean;
  readonly isToday: boolean;
  readonly isScheduled: boolean;
  /** A plan this week, whose open spots and missing answers show once they are read. */
  readonly showsNeed: boolean;
  readonly onOpen: () => void;
}

/**
 * One plan in the agenda: its day, the service type, the plan and series titles, and a green dot
 * when the signed-in person is scheduled. The pressed fill shows instantly.
 */
export const AgendaPlanRow = ({
  row,
  showsDay,
  isToday,
  isScheduled,
  showsNeed,
  onOpen,
}: AgendaPlanRowProps) => {
  const timeZone = useOrgTimeZone();
  const need = useStaffingNeed(row, showsNeed);
  const isAccessibilitySize =
    useWindowDimensions().fontScale >= ACCESSIBILITY_FONT_SCALE;
  const lines = isAccessibilitySize ? 3 : 1;
  const detail = formatPlanDetail(row);
  const label = [
    row.serviceTypeName,
    formatPlanDate(row.sortDate, timeZone),
    detail,
    need?.label ?? null,
    isScheduled ? "you're scheduled" : null,
  ]
    .filter((part) => part !== null)
    .join(", ");
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onOpen}
      style={({ pressed }) => [
        styles.row,
        pressed ? { backgroundColor: colors.surfaceHighlight } : null,
      ]}
      testID={`agenda-row-${row.planId}`}
    >
      <DayLabel date={row.sortDate} hidden={!showsDay} isToday={isToday} />
      <View style={styles.text}>
        <AppText font="rowTitleEmphasized" numberOfLines={lines}>
          {row.serviceTypeName}
        </AppText>
        {detail === null ? null : (
          <AppText
            color={colors.inkSecondary}
            ellipsizeMode="middle"
            font="rowDetail"
            numberOfLines={lines}
          >
            {detail}
          </AppText>
        )}
      </View>
      {need === null ? null : (
        <AppText
          color={toneColors[need.tone].text}
          font="rowDetail"
          numberOfLines={1}
          tabular
          weight="medium"
        >
          {need.label}
        </AppText>
      )}
      {isScheduled ? (
        <View style={styles.mark}>
          <StatusDot size={8} tone="confirmed" />
        </View>
      ) : null}
    </Pressable>
  );
};
