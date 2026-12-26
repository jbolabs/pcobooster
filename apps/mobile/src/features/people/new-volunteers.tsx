import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { describeNewVolunteer } from "@pcobooster/planning-center-models/new-volunteers";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { useNavigationPath } from "../../app-shell/use-navigation-path";
import { CardHeader } from "../../components/card-header";
import { Hairline } from "../../components/hairline";
import { PersonAvatar } from "../../components/person-avatar";
import { PillButton } from "../../components/pill-button";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Metrics, Spacing } from "../../design/metrics";
import { useIsAccessibilitySize } from "../../design/use-accessibility-size";
import { useOrgTimeZone } from "../../lib/environment";
import { assignHref } from "../plan/reads";
import { SEPARATOR } from "./dashboard";
import { useOpenPerson } from "./person-selection";
import { peopleTestIds } from "./routes";
import { formatWeekdayDayKey } from "./team-health";
import { useNextOpenPlan } from "./use-new-volunteers";
import type { NewVolunteer } from "./use-new-volunteers";

/** Everyone in the scope follows below, so this list starts short. */
const SHOWN_AT_FIRST = 3;
const AVATAR_INSET = Spacing.lg + 32 + Spacing.md;

const styles = StyleSheet.create({
  action: { paddingRight: Spacing.lg },
  /** Under the text at large text sizes, which it would squeeze. */
  actionWide: {
    alignItems: "stretch",
    paddingBottom: Spacing.md,
    paddingLeft: Spacing.lg,
  },
  card: { marginHorizontal: Spacing.lg },
  highlighted: { backgroundColor: colors.surfaceHighlight },
  more: { alignItems: "flex-start", paddingHorizontal: Spacing.lg },
  person: {
    alignItems: "center",
    flexDirection: "row",
    flexGrow: 1,
    flexShrink: 1,
    gap: Spacing.md,
    minHeight: Metrics.minimumTapTarget + Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + 2,
  },
  row: { alignItems: "center", flexDirection: "row" },
  rowStacked: { alignItems: "stretch", flexDirection: "column" },
  section: { gap: Spacing.sm },
  text: { flex: 1, gap: Spacing.xxs },
});

/** Opens Assign at their position on the next date they can serve; nothing without one. */
const ScheduleButton = ({
  volunteer: { member, position },
  serviceTypeId,
}: {
  volunteer: NewVolunteer;
  serviceTypeId: string;
}) => {
  const router = useRouter();
  const navigationPath = useNavigationPath();
  const zone = useOrgTimeZone();
  const largeText = useIsAccessibilitySize();
  const plan = useNextOpenPlan(member, serviceTypeId);
  if (plan === undefined || plan === null) {
    return null;
  }
  return (
    <PillButton
      accessibilityHint={`On ${formatCalendarDateLabel(plan.sortDate, zone, "weekdayMonthDay")}`}
      kind="secondary"
      onPress={() => {
        router.push(
          navigationPath(
            assignHref(
              { serviceTypeId, planId: plan.id },
              position.teamId,
              position.id
            )
          )
        );
      }}
      testID={peopleTestIds.scheduleNew(member.id)}
      title="Schedule"
      wide={largeText}
    />
  );
};

const VolunteerRow = ({
  volunteer,
  separated,
}: {
  volunteer: NewVolunteer;
  separated: boolean;
}) => {
  const { open, selectedId } = useOpenPerson();
  const largeText = useIsAccessibilitySize();
  const {
    member,
    nextServingOn,
    position: { serviceTypeId },
  } = volunteer;
  const selected = selectedId === member.id;
  const line = [
    describeNewVolunteer(volunteer),
    nextServingOn === null
      ? null
      : `Next ${formatWeekdayDayKey(nextServingOn)}`,
  ]
    .filter((part) => part !== null)
    .join(SEPARATOR);
  return (
    <View style={selected ? styles.highlighted : null}>
      {separated ? (
        <Hairline color={colors.hairlineSubtle} inset={AVATAR_INSET} />
      ) : null}
      <View
        key={largeText ? "stacked" : "beside"}
        style={[styles.row, largeText ? styles.rowStacked : null]}
      >
        <Pressable
          accessibilityHint="Shows their serving, month, and blockouts"
          accessibilityLabel={`${member.name}, ${line}`}
          accessibilityRole="button"
          accessibilityState={{ selected }}
          onPress={() => {
            open(member.id);
          }}
          style={({ pressed }) => [
            styles.person,
            pressed ? styles.highlighted : null,
          ]}
        >
          <PersonAvatar
            name={member.name}
            photoUrl={member.photoThumbnailUrl}
          />
          <View style={styles.text}>
            <AppText color={colors.ink} font="rowTitle">
              {member.name}
            </AppText>
            <AppText color={colors.inkSecondary} font="meta" tabular>
              {line}
            </AppText>
          </View>
        </Pressable>
        {nextServingOn === null && serviceTypeId !== null ? (
          <View style={[styles.action, largeText ? styles.actionWide : null]}>
            <ScheduleButton
              serviceTypeId={serviceTypeId}
              volunteer={volunteer}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
};

/** New people who have barely served, each with the next date they could; nothing without any. */
export const NewVolunteers = ({
  entries,
}: {
  entries: readonly NewVolunteer[];
}) => {
  const [showsAll, setShowsAll] = useState(false);
  if (entries.length === 0) {
    return null;
  }
  const shown = showsAll ? entries : entries.slice(0, SHOWN_AT_FIRST);
  return (
    <View style={styles.section}>
      <SurfaceCard padding="none" style={styles.card}>
        <CardHeader summary={String(entries.length)} title="New to the team" />
        {shown.map((volunteer, index) => (
          <VolunteerRow
            key={volunteer.member.id}
            separated={index > 0}
            volunteer={volunteer}
          />
        ))}
      </SurfaceCard>
      {shown.length < entries.length ? (
        <View style={styles.more}>
          <PillButton
            kind="outline"
            onPress={() => {
              setShowsAll(true);
            }}
            size="small"
            testID={peopleTestIds.showAllNew}
            title={`Show all ${entries.length}`}
          />
        </View>
      ) : null}
    </View>
  );
};
