import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { describeNewVolunteer } from "@pcobooster/planning-center-models/new-volunteers";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { useNavigationPath } from "../../app-shell/use-navigation-path";
import { Hairline } from "../../components/hairline";
import { PersonAvatar } from "../../components/person-avatar";
import { PillButton } from "../../components/pill-button";
import { SectionHeader } from "../../components/section-header";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Metrics, Spacing } from "../../design/metrics";
import { useOrgTimeZone } from "../../lib/environment";
import { assignHref } from "../plan/reads";
import { peopleDestinations, peopleTestIds } from "./routes";
import { formatDayKey, formatWeekdayDayKey } from "./team-health";
import { useNextOpenPlan } from "./use-new-volunteers";
import type { NewVolunteer } from "./use-new-volunteers";

/** Everyone in the scope follows below, so this list starts short. */
const SHOWN_AT_FIRST = 3;
const AVATAR_INSET = Spacing.lg + 32 + Spacing.md;

const styles = StyleSheet.create({
  card: { marginHorizontal: Spacing.lg },
  header: { paddingHorizontal: Spacing.lg },
  more: { alignItems: "flex-start", paddingHorizontal: Spacing.lg },
  person: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: Spacing.md,
    minHeight: Metrics.minimumTapTarget + Spacing.sm,
    paddingLeft: Spacing.lg,
    paddingVertical: Spacing.sm + 2,
  },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.md,
    paddingRight: Spacing.lg,
  },
  section: { gap: Spacing.sm },
  text: { flex: 1, gap: Spacing.xxs },
});

/** Opens Assign at their position on the next date they can serve; nothing until one is known. */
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
  const plan = useNextOpenPlan(member.id, serviceTypeId);
  return plan === null ? null : (
    <PillButton
      kind="outline"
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
      size="small"
      testID={peopleTestIds.scheduleNew(member.id)}
      title={`Schedule ${formatCalendarDateLabel(plan.sortDate, zone, "monthDay")}`}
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
  const router = useRouter();
  const { member, joinedOn, nextServingOn, position } = volunteer;
  const serving = describeNewVolunteer(volunteer);
  const joined = `Joined ${formatDayKey(joinedOn)}`;
  return (
    <View>
      {separated ? (
        <Hairline color={colors.hairlineSubtle} inset={AVATAR_INSET} />
      ) : null}
      <View style={styles.row}>
        <Pressable
          accessibilityHint="Shows their serving, month, and blockouts"
          accessibilityLabel={`${member.name}, ${serving}, ${joined}`}
          accessibilityRole="button"
          onPress={() => {
            router.push(peopleDestinations.person(member.id));
          }}
          style={({ pressed }) => [
            styles.person,
            pressed ? { backgroundColor: colors.surfaceHighlight } : null,
          ]}
        >
          <PersonAvatar
            name={member.name}
            photoUrl={member.photoThumbnailUrl}
          />
          <View style={styles.text}>
            <AppText
              color={colors.ink}
              font="rowTitleEmphasized"
              numberOfLines={1}
            >
              {member.name}
            </AppText>
            <AppText color={colors.inkSecondary} font="meta" numberOfLines={2}>
              {serving}
            </AppText>
            <AppText color={colors.inkSecondary} font="meta" tabular>
              {joined}
            </AppText>
          </View>
        </Pressable>
        {nextServingOn === null ? null : (
          <AppText color={colors.inkSecondary} font="meta" tabular>
            {`Next ${formatWeekdayDayKey(nextServingOn)}`}
          </AppText>
        )}
        {nextServingOn === null && position.serviceTypeId !== null ? (
          <ScheduleButton
            serviceTypeId={position.serviceTypeId}
            volunteer={volunteer}
          />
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
      <View style={styles.header}>
        <SectionHeader count={entries.length} title="New to the team" />
      </View>
      <SurfaceCard padding="none" style={styles.card}>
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
