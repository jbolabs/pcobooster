import { formatPlanDateTile } from "@pcobooster/planning-center-models/service-plans";
import { StyleSheet, View, useWindowDimensions } from "react-native";

import { AppText } from "../design/app-text";
import { colors } from "../design/colors";
import { Metrics, Spacing } from "../design/metrics";
import { useIsAccessibilitySize } from "../design/use-accessibility-size";
import { useOrgTimeZone } from "../lib/environment";

/** The column grows with the text size up to this width. */
const MAX_COLUMN_WIDTH = 112;

/** At accessibility text sizes the day goes above its row's text instead of beside it. */
export const useStacksDay = useIsAccessibilitySize;

/** The day column's width at the current text size, for hairlines that line up past it. */
export const useDayColumnWidth = (): number => {
  const { fontScale } = useWindowDimensions();
  return Math.min(Metrics.dayColumnWidth * fontScale, MAX_COLUMN_WIDTH);
};

const styles = StyleSheet.create({
  column: { alignItems: "baseline", flexDirection: "row", gap: Spacing.xs + 2 },
  day: { textAlign: "right" },
  stacked: { flex: 0 },
  weekday: { flex: 1 },
});

interface DayLabelProps {
  readonly date: Date;
  /** Today's date is blue. */
  readonly isToday?: boolean;
  /** Keeps the column's space without drawing it (later rows of the same day). */
  readonly hidden?: boolean;
}

/**
 * A plan's day as a text column: "Thu 24" on the organization calendar, with weekdays and day
 * numbers each lined up down the list. Decorative: rows speak the full date.
 */
export const DayLabel = ({
  date,
  isToday = false,
  hidden = false,
}: DayLabelProps) => {
  const { weekday, day } = formatPlanDateTile(date, useOrgTimeZone());
  const width = useDayColumnWidth();
  const stacked = useStacksDay();
  if (stacked && hidden) {
    return null;
  }
  return (
    <View
      // A row turned back from a stack keeps the stack's sizes, and its text overlaps.
      key={stacked ? "stacked" : "beside"}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.column,
        stacked ? null : { opacity: hidden ? 0 : 1, width },
      ]}
    >
      <AppText
        color={isToday ? colors.statusInfoText : colors.inkSecondary}
        font="rowDetail"
        numberOfLines={1}
        style={stacked ? styles.stacked : styles.weekday}
      >
        {weekday}
      </AppText>
      <AppText
        color={isToday ? colors.statusInfoText : colors.ink}
        font="rowTitle"
        numberOfLines={1}
        style={styles.day}
        tabular
        weight="semibold"
      >
        {day}
      </AppText>
    </View>
  );
};
