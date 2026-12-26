import type {
  PlanMonthGroup,
  ServicePlanRow,
} from "@pcobooster/planning-center-models/service-plans";
import { Fragment } from "react";
import { StyleSheet, View } from "react-native";

import { useDayColumnWidth } from "../../components/day-label";
import { Hairline } from "../../components/hairline";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Spacing } from "../../design/metrics";
import { AgendaPlanRow } from "./agenda-plan-row";

const styles = StyleSheet.create({
  card: { marginBottom: Spacing.lg, marginHorizontal: Spacing.lg },
  heading: {
    backgroundColor: colors.surfaceCanvas,
    paddingBottom: Spacing.sm,
    paddingHorizontal: Spacing.xxxl,
    paddingTop: Spacing.md,
  },
});

/** "October 2026", pinned while its month scrolls. */
export const AgendaMonthHeading = ({ title }: { title: string }) => (
  <View style={styles.heading}>
    <AppText
      accessibilityRole="header"
      font="subheadline"
      numberOfLines={1}
      weight="semibold"
    >
      {title}
    </AppText>
  </View>
);

const partIn = (
  planId: string,
  plansToAnswer: ReadonlySet<string>,
  myPlanIds: ReadonlySet<string>
): "confirmed" | "pending" | null => {
  if (plansToAnswer.has(planId)) {
    return "pending";
  }
  return myPlanIds.has(planId) ? "confirmed" : null;
};

interface AgendaMonthCardProps {
  readonly month: PlanMonthGroup;
  readonly todayKey: string;
  readonly myPlanIds: ReadonlySet<string>;
  /** Plans waiting for the person's answer. */
  readonly plansToAnswer: ReadonlySet<string>;
  readonly weekPlanIds: ReadonlySet<string>;
  readonly onOpen: (row: ServicePlanRow) => void;
}

/** One organization month's days in one card, divided by hairlines (iPhone layout). */
export const AgendaMonthCard = ({
  month,
  todayKey,
  myPlanIds,
  plansToAnswer,
  weekPlanIds,
  onOpen,
}: AgendaMonthCardProps) => {
  const dayWidth = useDayColumnWidth();
  return (
    <SurfaceCard padding="none" style={styles.card}>
      {month.days.map((day, dayIndex) => (
        <Fragment key={day.dayKey}>
          {dayIndex > 0 ? <Hairline color={colors.hairlineSubtle} /> : null}
          {day.rows.map((row, index) => (
            <Fragment key={row.planId}>
              {index > 0 ? (
                <Hairline
                  color={colors.hairlineSubtle}
                  inset={Spacing.lg + dayWidth + Spacing.lg}
                />
              ) : null}
              <AgendaPlanRow
                mine={partIn(row.planId, plansToAnswer, myPlanIds)}
                isToday={day.dayKey === todayKey}
                onOpen={() => {
                  onOpen(row);
                }}
                row={row}
                showsDay={index === 0}
                showsNeed={weekPlanIds.has(row.planId)}
              />
            </Fragment>
          ))}
        </Fragment>
      ))}
    </SurfaceCard>
  );
};
