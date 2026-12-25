import { weekConflicts } from "@pcobooster/client/team-away";
import {
  buildWeeksPeople,
  keepOrder,
} from "@pcobooster/planning-center-models/weeks-people";
import type {
  WeekPerson,
  WeeksPeopleRow,
} from "@pcobooster/planning-center-models/weeks-people";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { CardHeader } from "../../components/card-header";
import { Hairline } from "../../components/hairline";
import { StatusDot } from "../../components/status-dot";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Metrics, Spacing } from "../../design/metrics";
import { scheduleStatusLabel, toneColors } from "../../design/status";
import { useAccessibilityTextSize } from "../../design/text-size";
import { useOrgTimeZone } from "../../lib/environment";
import { weekLines, weekMark } from "./presentation";
import type { PersonWeek, WeekLine, WeekMark } from "./presentation";
import { weeksTestIds } from "./routes";
import { useTeamAway } from "./use-weeks";
import type { Week } from "./use-weeks";

/** Six columns and a readable name fit the narrowest iPhone. */
export const WEEK_COLUMN_WIDTH = 30;

const styles = StyleSheet.create({
  card: { marginBottom: Spacing.md, marginHorizontal: Spacing.lg },
  cell: { alignItems: "center", width: WEEK_COLUMN_WIDTH },
  dash: {
    backgroundColor: colors.inkTertiary,
    borderRadius: 1,
    height: 2,
    width: 10,
  },
  line: {
    flexDirection: "row",
    gap: Spacing.md,
    minHeight: Metrics.minimumTapTarget,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + 2,
  },
  lines: { paddingBottom: Spacing.sm },
  lineText: { flex: 1, gap: Spacing.xxs },
  stacked: { flexDirection: "column", gap: Spacing.xs },
  stackedText: { gap: Spacing.xxs },
  name: { flex: 1, paddingRight: Spacing.sm },
  row: {
    alignItems: "center",
    flexDirection: "row",
    minHeight: Metrics.minimumTapTarget,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
});

const NO_MEMBERS: readonly WeekPerson[] = [];

const pressedFill = ({ pressed }: { pressed: boolean }) =>
  pressed ? { backgroundColor: colors.surfaceHighlight } : null;

const Mark = ({ mark }: { mark: WeekMark }) => {
  if (mark === null) {
    return null;
  }
  return mark === "away" ? (
    <View style={styles.dash} />
  ) : (
    <StatusDot pulses={false} status={mark} />
  );
};

/** One week in words; a week they serve opens their status on that plan. */
const Line = ({ line, onOpen }: { line: WeekLine; onOpen: () => void }) => {
  const stacked = useAccessibilityTextSize();
  return (
    <Pressable
      accessibilityRole={line.assignment === null ? "text" : "button"}
      disabled={line.assignment === null}
      onPress={onOpen}
      style={(state) => [
        styles.line,
        stacked ? styles.stacked : null,
        pressedFill(state),
      ]}
      testID={weeksTestIds.line(line.key)}
    >
      <View style={stacked ? styles.stackedText : styles.lineText}>
        <AppText
          color={line.assignment === null ? colors.inkSecondary : colors.ink}
          font="rowDetail"
        >
          {line.text}
        </AppText>
        <AppText color={colors.inkSecondary} font="meta" tabular>
          {line.date}
        </AppText>
        {line.warning === null ? null : (
          <AppText color={toneColors.pending.text} font="meta">
            {line.warning}
          </AppText>
        )}
      </View>
      {line.status === null ? null : (
        <AppText color={toneColors[line.status].text} font="meta">
          {scheduleStatusLabel[line.status]}
        </AppText>
      )}
    </Pressable>
  );
};

const PersonRow = ({
  serviceTypeId,
  teamId,
  row,
  weeks,
}: {
  serviceTypeId: string;
  teamId: string;
  row: WeeksPeopleRow;
  weeks: readonly PersonWeek[];
}) => {
  const [expanded, setExpanded] = useState(false);
  const router = useRouter();
  const timeZone = useOrgTimeZone();
  const { cells, person, served } = row;
  const lines = weekLines(row, weeks, timeZone);
  const isEmpty = lines.length === 0;
  return (
    <View>
      <Pressable
        accessibilityLabel={`${person.name}, serves ${served} of ${weeks.length}`}
        accessibilityRole={isEmpty ? "text" : "button"}
        accessibilityState={isEmpty ? undefined : { expanded }}
        disabled={isEmpty}
        onPress={() => {
          setExpanded(!expanded);
        }}
        style={(state) => [styles.row, pressedFill(state)]}
        testID={weeksTestIds.person(teamId, person.id)}
      >
        <AppText
          color={served === 0 ? colors.inkSecondary : colors.ink}
          font="rowDetail"
          numberOfLines={2}
          style={styles.name}
        >
          {person.name}
        </AppText>
        {weeks.map(({ week, away }, index) => {
          const cell = cells[index];
          return (
            <View key={week.plan.id} style={styles.cell}>
              {cell === undefined ? null : <Mark mark={weekMark(cell, away)} />}
            </View>
          );
        })}
      </Pressable>
      {expanded && !isEmpty ? (
        <View style={styles.lines}>
          {lines.map((line) => (
            <Line
              key={line.key}
              line={line}
              onOpen={() => {
                if (line.assignment === null) {
                  return;
                }
                const { position, person: scheduled } = line.assignment;
                router.push({
                  pathname: "/lineup-person",
                  params: {
                    serviceTypeId,
                    planId: line.planId,
                    teamId: position.teamId,
                    positionId: position.id,
                    personId: scheduled.personId ?? scheduled.id,
                  },
                });
              }}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
};

/** One team's people, busiest first, with a mark for every week they serve or can't. */
export const WeeksTeam = ({
  serviceTypeId,
  teamId,
  teamName,
  weeks,
}: {
  serviceTypeId: string;
  teamId: string;
  teamName: string;
  weeks: readonly Week[];
}) => {
  const timeZone = useOrgTimeZone();
  const away = useTeamAway(serviceTypeId, teamId, weeks);
  const marks = weeks.map((week) => ({
    week,
    away: new Map(
      away?.byPlanId
        .get(week.plan.id)
        ?.map((member) => [member.person.id, member.away])
    ),
    conflicts: weekConflicts(away, week, timeZone),
  }));
  const [order, setOrder] = useState<readonly string[] | null>(null);
  const rows = keepOrder(
    buildWeeksPeople(
      teamId,
      weeks.map(({ groups }) => groups),
      away?.members ?? NO_MEMBERS
    ),
    order
  );
  // Kept from the start: who else is on the team arrives later, and goes last.
  if (order === null) {
    setOrder(rows.map(({ person }) => person.id));
  }
  return (
    <SurfaceCard padding="none" style={styles.card}>
      <CardHeader title={teamName} />
      {rows.map((row, index) => (
        <View key={row.person.id}>
          {index === 0 ? null : (
            <Hairline color={colors.hairlineSubtle} inset={Spacing.lg} />
          )}
          <PersonRow
            row={row}
            serviceTypeId={serviceTypeId}
            teamId={teamId}
            weeks={marks.map((mark) => ({
              week: mark.week,
              away: mark.away.get(row.person.id),
              conflict: mark.conflicts.get(row.person.id),
            }))}
          />
        </View>
      ))}
    </SurfaceCard>
  );
};
