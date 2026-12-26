import { useRouter } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";

import { Glyph } from "../../components/glyph";
import { Hairline } from "../../components/hairline";
import { StatusDot } from "../../components/status-dot";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Metrics, Spacing } from "../../design/metrics";
import type { AppSymbolName } from "../../design/symbols";
import { MY_SCHEDULE_PATH, myScheduleTestIds } from "../my-schedule/routes";
import { weeksHref, weeksTestIds } from "../weeks/routes";

const ICON_WIDTH = 20;

const styles = StyleSheet.create({
  card: { marginBottom: Spacing.sm, marginHorizontal: Spacing.lg },
  icon: { alignItems: "center", width: ICON_WIDTH },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.md,
    minHeight: Metrics.minimumTapTarget + Spacing.xs,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  title: { flex: 1 },
});

const Shortcut = ({
  title,
  symbol,
  href,
  testID,
  accessibilityHint,
}: {
  title: string;
  /** Null marks something waiting for the person, with the dot their plans carry for it. */
  symbol: AppSymbolName | null;
  href: string;
  testID: string;
  accessibilityHint?: string;
}) => {
  const router = useRouter();
  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityLabel={title}
      accessibilityRole="button"
      onPress={() => {
        router.push(href);
      }}
      style={({ pressed }) => [
        styles.row,
        pressed ? { backgroundColor: colors.surfaceHighlight } : null,
      ]}
      testID={testID}
    >
      <View style={styles.icon}>
        {symbol === null ? (
          <StatusDot size={8} tone="pending" />
        ) : (
          <Glyph color={colors.inkSecondary} size={18} symbol={symbol} />
        )}
      </View>
      <AppText font="rowTitle" style={styles.title} tabular>
        {title}
      </AppText>
      <Glyph color={colors.inkTertiary} size={13} symbol="chevronRight" />
    </Pressable>
  );
};

/** Above the plans: the person's own schedule, and who serves over the coming weeks. */
export const ShortcutsCard = ({
  mySchedule,
  weeksServiceTypeId,
}: {
  /** Requests waiting for an answer; null for a demo visitor, who has no schedule. */
  mySchedule: { readonly toAnswer: number } | null;
  weeksServiceTypeId: string | undefined;
}) =>
  mySchedule === null && weeksServiceTypeId === undefined ? null : (
    <SurfaceCard padding="none" style={styles.card}>
      {mySchedule === null ? null : (
        <Shortcut
          accessibilityHint="Opens your requests and blocked days"
          href={MY_SCHEDULE_PATH}
          symbol={mySchedule.toAnswer === 0 ? "mySchedule" : null}
          testID={myScheduleTestIds.link}
          title={
            mySchedule.toAnswer === 0
              ? "My schedule"
              : `${mySchedule.toAnswer} to answer`
          }
        />
      )}
      {mySchedule === null || weeksServiceTypeId === undefined ? null : (
        <Hairline
          color={colors.hairlineSubtle}
          inset={Spacing.lg + ICON_WIDTH + Spacing.md}
        />
      )}
      {weeksServiceTypeId === undefined ? null : (
        <Shortcut
          href={weeksHref(weeksServiceTypeId)}
          symbol="calendarDay"
          testID={weeksTestIds.link}
          title="Weeks"
        />
      )}
    </SurfaceCard>
  );
