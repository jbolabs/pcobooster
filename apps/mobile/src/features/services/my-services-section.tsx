import {
  formatPlanDate,
  formatPlanRelativeDay,
} from "@pcobooster/planning-center-models/service-plans";
import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import {
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";

import { DateTile } from "../../components/date-tile";
import { PillButton } from "../../components/pill-button";
import { PressScale } from "../../components/press-scale";
import { SectionHeader } from "../../components/section-header";
import { Skeleton } from "../../components/skeleton";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Spacing } from "../../design/metrics";
import { useIsAccessibilitySize } from "../../design/use-accessibility-size";
import { useClock, useOrgTimeZone } from "../../lib/environment";
import { myScheduleTestIds } from "../my-schedule/routes";

/** Cards are 80% of the row, at most 300 pt (Swift `containerRelativeFrame`). */
const CARD_FRACTION = 0.8;
const CARD_MAX_WIDTH = 300;
const SKELETON_CARD_HEIGHT = 84;
const SKELETON_CARDS = [0, 1, 2] as const;

const styles = StyleSheet.create({
  card: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.md,
  },
  header: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg + Spacing.xs,
  },
  row: { gap: Spacing.md, paddingHorizontal: Spacing.lg },
  section: { gap: Spacing.sm + 2, paddingBottom: Spacing.lg },
  headerStacked: { alignItems: "flex-start", flexDirection: "column" },
  text: { flex: 1, gap: Spacing.xxs },
  title: { flex: 1 },
});

const MyServiceCard = ({
  row,
  width,
  onOpen,
}: {
  row: ServicePlanRow;
  width: number;
  onOpen: () => void;
}) => {
  const timeZone = useOrgTimeZone();
  const relativeDay = formatPlanRelativeDay(
    row.sortDate,
    useClock().now(),
    timeZone
  );
  const label = [
    relativeDay,
    row.serviceTypeName,
    formatPlanDate(row.sortDate, timeZone),
    row.planTitle,
  ]
    .filter((part) => part !== null && part !== "")
    .join(", ");
  return (
    <PressScale
      accessibilityLabel={label}
      onPress={onOpen}
      style={{ width }}
      testID={`my-service-${row.planId}`}
    >
      <SurfaceCard contentStyle={styles.card} padding="compact">
        <DateTile date={row.sortDate} />
        <View style={styles.text}>
          {relativeDay === null ? null : (
            <AppText
              color={colors.statusConfirmedText}
              font="footnote"
              numberOfLines={1}
              weight="semibold"
            >
              {relativeDay}
            </AppText>
          )}
          <AppText font="rowTitleEmphasized" numberOfLines={1}>
            {row.serviceTypeName}
          </AppText>
          {row.planTitle === "" ? null : (
            <AppText
              color={colors.inkSecondary}
              ellipsizeMode="middle"
              font="rowDetail"
              numberOfLines={1}
            >
              {row.planTitle}
            </AppText>
          )}
        </View>
      </SurfaceCard>
    </PressScale>
  );
};

interface MyServicesSectionProps {
  readonly rows: readonly ServicePlanRow[];
  readonly isLoading: boolean;
  readonly onOpen: (row: ServicePlanRow) => void;
  /** Requests waiting for an answer. */
  readonly pendingCount: number;
  /** Opens the person's own schedule; null for a demo visitor, who has none. */
  readonly onOpenMySchedule: (() => void) | null;
}

/**
 * "Your services": upcoming plans the signed-in person is on, as cards with the date tile and a
 * relative day, in a row that snaps card by card. With none, only the link to the person's own
 * schedule stays, so days can still be blocked.
 */
export const MyServicesSection = ({
  rows,
  isLoading,
  onOpen,
  pendingCount,
  onOpenMySchedule,
}: MyServicesSectionProps) => {
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(
    CARD_MAX_WIDTH,
    (width - Spacing.lg * 2) * CARD_FRACTION
  );
  const isAccessibilitySize = useIsAccessibilitySize();
  const isEmpty = !isLoading && rows.length === 0;
  if (isEmpty && onOpenMySchedule === null) {
    return null;
  }
  return (
    <View style={styles.section}>
      <View
        style={[
          styles.header,
          isAccessibilitySize ? styles.headerStacked : null,
        ]}
      >
        <View style={isAccessibilitySize ? null : styles.title}>
          <SectionHeader
            count={isLoading ? undefined : rows.length}
            title="Your services"
          />
        </View>
        {onOpenMySchedule === null ? null : (
          <PillButton
            accessibilityHint="Opens your requests and blocked days"
            kind={pendingCount === 0 ? "secondary" : "primary"}
            onPress={onOpenMySchedule}
            size="small"
            testID={myScheduleTestIds.link}
            title={
              pendingCount === 0 ? "My schedule" : `${pendingCount} to answer`
            }
          />
        )}
      </View>
      {isEmpty ? null : (
        <ScrollView
          contentContainerStyle={styles.row}
          decelerationRate="fast"
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={cardWidth + Spacing.md}
        >
          {isLoading
            ? SKELETON_CARDS.map((index) => (
                <View key={index} style={{ width: cardWidth }}>
                  <Skeleton height={SKELETON_CARD_HEIGHT} variant="block" />
                </View>
              ))
            : rows.map((row) => (
                <MyServiceCard
                  key={row.planId}
                  onOpen={() => {
                    onOpen(row);
                  }}
                  row={row}
                  width={cardWidth}
                />
              ))}
        </ScrollView>
      )}
    </View>
  );
};
