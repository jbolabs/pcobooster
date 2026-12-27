import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import type { DatedPlan } from "@pcobooster/planning-center-models/recent-sets";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";

import { useProductClient } from "../../app-shell/queries";
import { useNavigationPath } from "../../app-shell/use-navigation-path";
import { useVisibleQuery } from "../../app-shell/visible-queries";
import { CardHeader } from "../../components/card-header";
import { Glyph } from "../../components/glyph";
import { KeyBadge } from "../../components/key-badge";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Metrics, Spacing } from "../../design/metrics";
import { useAccessibilityTextSize } from "../../design/text-size";
import { ReadStatus } from "../plan/read-status";
import { planHref, planReads } from "../plan/reads";
import { planSongHref } from "./reads";

const styles = StyleSheet.create({
  card: { marginBottom: Spacing.md, marginHorizontal: Spacing.lg },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.md,
    minHeight: Metrics.minimumTapTarget,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  status: { padding: Spacing.lg },
  title: { flex: 1 },
});

const songKey = ({ key }: PlanItem) => {
  const from = key?.startingKey ?? "";
  const to = key?.endingKey ?? "";
  if (from === "") {
    return null;
  }
  return to === "" || to === from ? (
    <KeyBadge songKey={from} />
  ) : (
    <KeyBadge from={from} to={to} />
  );
};

const SetSong = ({ item }: { item: PlanItem }) => {
  const router = useRouter();
  const { song } = item;
  return (
    <Pressable
      accessibilityRole={song === null ? undefined : "button"}
      disabled={song === null}
      onPress={() => {
        if (song !== null) {
          router.push(planSongHref(song.id, item));
        }
      }}
      style={({ pressed }) => [
        styles.row,
        pressed ? { backgroundColor: colors.surfaceHighlight } : null,
      ]}
      testID={`set-song-${item.id}`}
    >
      <AppText font="rowTitle" numberOfLines={2} style={styles.title}>
        {item.title}
      </AppText>
      <View>{songKey(item)}</View>
    </Pressable>
  );
};

/** One service's songs in order with their keys. The top row opens its plan. */
export const SetCard = ({
  plan,
  serviceTypeId,
  timeZone,
}: {
  plan: DatedPlan;
  serviceTypeId: string;
  timeZone: string;
}) => {
  const router = useRouter();
  const navigationPath = useNavigationPath();
  const ids = { serviceTypeId, planId: plan.id };
  const items = useVisibleQuery(planReads.items(useProductClient(), ids));
  const isLargeText = useAccessibilityTextSize();
  const songs = items.data?.filter(({ itemType }) => itemType === "song");
  return (
    <SurfaceCard padding="none" style={styles.card}>
      <Pressable
        accessibilityHint="Opens the plan"
        accessibilityRole="button"
        onPress={() => {
          router.push(navigationPath(planHref(ids, "Plan")));
        }}
        style={({ pressed }) =>
          pressed ? { backgroundColor: colors.surfaceHighlight } : null
        }
        testID={`set-${plan.id}`}
      >
        <CardHeader
          accessory={
            // Large text puts it under the date, where it points at nothing.
            isLargeText ? null : (
              <Glyph
                color={colors.inkTertiary}
                size={13}
                symbol="chevronRight"
              />
            )
          }
          title={formatCalendarDateLabel(
            plan.sortDate,
            timeZone,
            "weekdayMonthDay"
          )}
        />
      </Pressable>
      {songs === undefined ? (
        <View style={styles.status}>
          <ReadStatus
            error={items.error}
            retry={() => {
              void items.refetch();
            }}
          />
        </View>
      ) : null}
      {songs?.length === 0 ? (
        <View style={styles.row}>
          <AppText color={colors.inkSecondary} font="rowDetail">
            No songs yet
          </AppText>
        </View>
      ) : null}
      {songs?.map((item) => (
        <SetSong item={item} key={item.id} />
      ))}
    </SurfaceCard>
  );
};
