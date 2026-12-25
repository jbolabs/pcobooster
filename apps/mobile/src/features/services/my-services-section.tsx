import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import {
  formatPlanDate,
  formatPlanRelativeDay,
} from "@pcobooster/planning-center-models/service-plans";
import type { ServicePlanRow } from "@pcobooster/planning-center-models/service-plans";
import { Fragment, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { CardHeader } from "../../components/card-header";
import { DayLabel, useStacksDay } from "../../components/day-label";
import { Hairline } from "../../components/hairline";
import { PillButton } from "../../components/pill-button";
import { Skeleton } from "../../components/skeleton";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Metrics, Spacing } from "../../design/metrics";
import { useClock, useOrgTimeZone } from "../../lib/environment";
import { myScheduleTestIds } from "../my-schedule/routes";

/** Services shown before "Show all", so the agenda stays near the top. */
const PREVIEW_COUNT = 3;
const SKELETON_ROWS = [0, 1] as const;

const styles = StyleSheet.create({
  card: { marginBottom: Spacing.md, marginHorizontal: Spacing.lg },
  link: { alignItems: "flex-start", padding: Spacing.lg },
  row: {
    alignItems: "baseline",
    flexDirection: "row",
    gap: Spacing.lg,
    minHeight: Metrics.minimumTapTarget + Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + 2,
  },
  skeletonRow: { alignItems: "center" },
  stacked: { alignItems: "stretch", flexDirection: "column", gap: Spacing.xs },
  stackedText: { flex: 0 },
  text: { flex: 1, gap: Spacing.xxs },
  toggle: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: Metrics.minimumTapTarget,
  },
});

const pressedFill = ({ pressed }: { pressed: boolean }) =>
  pressed ? { backgroundColor: colors.surfaceHighlight } : null;

const MyServiceRow = ({
  row,
  onOpen,
}: {
  row: ServicePlanRow;
  onOpen: () => void;
}) => {
  const timeZone = useOrgTimeZone();
  const stacked = useStacksDay();
  const lines = stacked ? 3 : 1;
  const now = useClock().now();
  const relativeDay = formatPlanRelativeDay(row.sortDate, now, timeZone);
  const month = formatCalendarDateLabel(row.sortDate, timeZone, "monthShort");
  const isThisMonth =
    month === formatCalendarDateLabel(now, timeZone, "monthShort");
  // The day column has no month, so a later month's plan names it.
  const when = relativeDay ?? (isThisMonth ? null : month);
  const label = [
    relativeDay,
    row.serviceTypeName,
    formatPlanDate(row.sortDate, timeZone),
    row.planTitle,
  ]
    .filter((part) => part !== null && part !== "")
    .join(", ");
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onOpen}
      style={(state) => [
        styles.row,
        stacked ? styles.stacked : null,
        pressedFill(state),
      ]}
      testID={`my-service-${row.planId}`}
    >
      <DayLabel date={row.sortDate} isToday={relativeDay === "Today"} />
      <View style={[styles.text, stacked ? styles.stackedText : null]}>
        <AppText font="rowTitleEmphasized" numberOfLines={lines}>
          {row.serviceTypeName}
        </AppText>
        {row.planTitle === "" ? null : (
          <AppText
            color={colors.inkSecondary}
            font="rowDetail"
            numberOfLines={lines}
          >
            {row.planTitle}
          </AppText>
        )}
      </View>
      {when === null ? null : (
        <AppText color={colors.inkSecondary} font="rowDetail" tabular>
          {when}
        </AppText>
      )}
    </Pressable>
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
 * "Your services": the next plans the signed-in person is on, in one card with each day and how
 * far away it is. With none, only the link to the person's own schedule stays, so days can still
 * be blocked.
 */
export const MyServicesSection = ({
  rows,
  isLoading,
  onOpen,
  pendingCount,
  onOpenMySchedule,
}: MyServicesSectionProps) => {
  const [showsAll, setShowsAll] = useState(false);
  const stacked = useStacksDay();
  const isEmpty = !isLoading && rows.length === 0;
  if (isEmpty && onOpenMySchedule === null) {
    return null;
  }
  // "Show all" would take as much room as the one row it hides.
  const canCollapse = rows.length > PREVIEW_COUNT + 1;
  const shown = showsAll || !canCollapse ? rows : rows.slice(0, PREVIEW_COUNT);
  const link =
    onOpenMySchedule === null ? null : (
      <PillButton
        accessibilityHint="Opens your requests and blocked days"
        kind={pendingCount === 0 ? "secondary" : "primary"}
        onPress={onOpenMySchedule}
        size="small"
        testID={myScheduleTestIds.link}
        title={pendingCount === 0 ? "My schedule" : `${pendingCount} to answer`}
      />
    );
  return (
    <SurfaceCard padding="none" style={styles.card}>
      <CardHeader
        accessory={stacked ? null : link}
        summary={isLoading || isEmpty ? null : String(rows.length)}
        title="Your services"
      />
      {stacked && link !== null ? (
        <View style={styles.link}>{link}</View>
      ) : null}
      {isLoading
        ? SKELETON_ROWS.map((index) => (
            <View key={index} style={[styles.row, styles.skeletonRow]}>
              <Skeleton
                height={14}
                variant="text"
                width={Metrics.dayColumnWidth}
              />
              <Skeleton height={14} variant="text" width={150} />
            </View>
          ))
        : shown.map((row, index) => (
            <Fragment key={row.planId}>
              {index > 0 ? <Hairline color={colors.hairlineSubtle} /> : null}
              <MyServiceRow
                onOpen={() => {
                  onOpen(row);
                }}
                row={row}
              />
            </Fragment>
          ))}
      {!isLoading && canCollapse ? (
        <>
          <Hairline color={colors.hairlineSubtle} />
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setShowsAll(!showsAll);
            }}
            style={(state) => [styles.toggle, pressedFill(state)]}
            testID="my-services-toggle"
          >
            <AppText font="rowDetail" weight="medium">
              {showsAll ? "Show less" : `Show all ${rows.length}`}
            </AppText>
          </Pressable>
        </>
      ) : null}
    </SurfaceCard>
  );
};
