import {
  formatPlanDate,
  formatPlanDetail,
} from "@pcobooster/planning-center-models/service-plans";
import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import { Pressable, StyleSheet, View } from "react-native";

import { DayLabel, useStacksDay } from "../../components/day-label";
import { StatusDot } from "../../components/status-dot";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Metrics, Spacing } from "../../design/metrics";
import { toneColors } from "../../design/status";
import { useOrgTimeZone } from "../../lib/environment";
import { useStaffingNeed } from "./use-week-staffing";

const styles = StyleSheet.create({
  row: {
    alignItems: "baseline",
    flexDirection: "row",
    gap: Spacing.lg,
    minHeight: Metrics.minimumTapTarget + Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + 2,
  },
  name: { flexShrink: 1 },
  nameLine: { alignItems: "center", flexDirection: "row", gap: Spacing.sm },
  stacked: { alignItems: "stretch", flexDirection: "column", gap: Spacing.xs },
  stackedText: { flex: 0 },
  text: { flex: 1, gap: Spacing.xxs },
});

const mineLabels = {
  confirmed: "you’re scheduled",
  pending: "waiting for your answer",
} as const;

interface AgendaPlanRowProps {
  readonly row: ServicePlanRow;
  /** The day's first row carries the date; later rows keep its space. */
  readonly showsDay: boolean;
  readonly isToday: boolean;
  /** The signed-in person's own part in it; null when they aren't on it. */
  readonly mine: "confirmed" | "pending" | null;
  /** A plan this week, whose open spots and missing answers show once they are read. */
  readonly showsNeed: boolean;
  readonly onOpen: () => void;
}

/**
 * One plan in the agenda: its day, the service type, the plan and series titles, and a dot
 * when the signed-in person is on it, amber until they answer. The pressed fill shows instantly.
 */
export const AgendaPlanRow = ({
  row,
  showsDay,
  isToday,
  mine,
  showsNeed,
  onOpen,
}: AgendaPlanRowProps) => {
  const timeZone = useOrgTimeZone();
  const need = useStaffingNeed(row, showsNeed);
  const stacked = useStacksDay();
  const lines = stacked ? 3 : 1;
  const detail = formatPlanDetail(row);
  const label = [
    row.serviceTypeName,
    formatPlanDate(row.sortDate, timeZone),
    detail,
    need?.label ?? null,
    mine === null ? null : mineLabels[mine],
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
        stacked ? styles.stacked : null,
        pressed ? { backgroundColor: colors.surfaceHighlight } : null,
      ]}
      testID={`agenda-row-${row.planId}`}
    >
      <DayLabel date={row.sortDate} hidden={!showsDay} isToday={isToday} />
      <View style={[styles.text, stacked ? styles.stackedText : null]}>
        <View style={styles.nameLine}>
          <AppText
            font="rowTitleEmphasized"
            numberOfLines={lines}
            style={styles.name}
          >
            {row.serviceTypeName}
          </AppText>
          {mine === null ? null : <StatusDot size={8} tone={mine} />}
        </View>
        {detail === null ? null : (
          <AppText
            color={colors.inkSecondary}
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
    </Pressable>
  );
};
