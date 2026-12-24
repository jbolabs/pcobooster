import {
  formatCalendarDateLabel,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import { formatTimeOfDay } from "@pcobooster/planning-center-models/plan-overview";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { useIsOnline } from "../app-shell/connection";
import { AppText } from "../design/app-text";
import { colors } from "../design/colors";
import { Spacing } from "../design/metrics";
import { fontSize } from "../design/typography";
import { useClock, useOrgTimeZone } from "../lib/environment";
import { EmptyState } from "./empty-state";
import { Glyph } from "./glyph";

const styles = StyleSheet.create({
  notice: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.sm,
  },
  noticeInset: {
    paddingHorizontal: Spacing.lg + Spacing.xs,
    paddingVertical: Spacing.sm,
  },
});

const LOADS_LATER = "This loads when you’re back online.";

/**
 * Stands in for a loading skeleton: without a connection nothing is on its way, so it says so
 * instead of shimmering. The read starts by itself when the connection returns.
 */
export const LoadingOrOffline = ({
  children,
  compact = false,
}: {
  children: ReactNode;
  /** One line, for a section of a screen that shows other things. */
  compact?: boolean;
}): ReactNode => {
  const online = useIsOnline();
  if (online) {
    return children;
  }
  return compact ? (
    <AppText color={colors.inkSecondary} font="rowDetail">
      {`You’re offline. ${LOADS_LATER}`}
    </AppText>
  ) : (
    <EmptyState
      artwork="offline"
      description={LOADS_LATER}
      title="You’re offline"
    />
  );
};

/** "10:42 AM" today, otherwise "Dec 20", in the organization's zone. */
const useSavedLabel = (savedAt: number | undefined): string | null => {
  const timeZone = useOrgTimeZone();
  const now = useClock().now();
  if (savedAt === undefined || savedAt === 0) {
    return null;
  }
  const saved = new Date(savedAt);
  return formatCalendarDayInTimeZone(saved, timeZone) ===
    formatCalendarDayInTimeZone(now, timeZone)
    ? formatTimeOfDay(saved, timeZone)
    : formatCalendarDateLabel(saved, timeZone, "monthDay");
};

/** One quiet line above what this device saved, only while there is no connection. */
export const OfflineNotice = ({
  savedAt,
  inset = true,
}: {
  savedAt?: number;
  /** Off where the screen's content already keeps its own margins. */
  inset?: boolean;
}) => {
  const online = useIsOnline();
  const saved = useSavedLabel(savedAt);
  return online ? null : (
    <View
      accessible
      style={[styles.notice, inset ? styles.noticeInset : null]}
      testID="offline-notice"
    >
      <Glyph
        color={colors.inkSecondary}
        size={fontSize("meta")}
        symbol="offline"
      />
      <AppText color={colors.inkSecondary} font="meta">
        {saved === null ? "Offline" : `Offline · Updated ${saved}`}
      </AppText>
    </View>
  );
};
