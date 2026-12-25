import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { groupRankingReasons } from "@pcobooster/planning-center-models/ranking-reasons";
import { buildScheduleDays } from "@pcobooster/planning-center-models/schedule-days";
import type { PersonWithAvailability } from "@pcobooster/planning-center-models/types";
import { useRouter } from "expo-router";
import { Modal, ScrollView, StyleSheet, View } from "react-native";

import { BottomActionBar } from "../../components/bottom-action-bar";
import { PersonAvatar } from "../../components/person-avatar";
import { PillButton } from "../../components/pill-button";
import { StatusBadge } from "../../components/status-badge";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { useOpenPlanningCenterPerson } from "../plan/roster-links";
import { TirednessMeter } from "./candidate-row";
import { DayBars } from "./day-bars";
import { candidatePresentation, preferenceLines } from "./presentation";
import type { CandidatePresentation, ResolvedSlot } from "./presentation";

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surfaceCanvas },
  content: { padding: 16, gap: 20 },
});
const rehearsals = (count: number): string =>
  `${count} ${count === 1 ? "rehearsal" : "rehearsals"}`;
const declineMessage = (note: string | null | undefined): string => {
  const trimmed = note?.trim() ?? "";
  return trimmed === ""
    ? "No note was saved with this decline in Planning Center."
    : trimmed;
};
/** Blocked, their status on the slot, or how tired they are, as Swift's `stateBadge`. */
const HeaderBadge = ({
  presentation,
}: {
  presentation: CandidatePresentation;
}) => {
  if (presentation.blocked) {
    return <StatusBadge title="Blocked" tone="pending" symbol="locked" />;
  }
  if (presentation.status !== undefined) {
    return <StatusBadge status={presentation.status} />;
  }
  const { tiredness } = presentation;
  return tiredness === undefined ? null : (
    <StatusBadge title={tiredness.label} tone={tiredness.tone} />
  );
};
interface CandidateDetailProps {
  person: PersonWithAvailability;
  slot: ResolvedSlot;
  date: Date;
  zone: string;
  busy: boolean;
  notNotified: boolean;
  canSchedule: boolean;
  showsPersonLink: boolean;
  /** Closes the sheet. Left out where the detail stays beside the list. */
  onClose?: () => void;
  onAdd: () => void;
  onStatus: () => void;
  onRemove: () => void;
}

/** One candidate's history, tiredness and preferences, beside the list on iPad. */
export const CandidatePane = ({
  person,
  slot,
  date,
  zone,
  busy,
  notNotified,
  canSchedule,
  showsPersonLink,
  onClose,
  onAdd,
  onStatus,
  onRemove,
}: CandidateDetailProps) => {
  const presentation = candidatePresentation(person, slot, date, zone);
  const router = useRouter();
  const openPlanningCenterPerson = useOpenPlanningCenterPerson();
  const declineReason = declineMessage(person.selectedPlanDeclineReason);
  const { frequency } = person;
  const preferences =
    person.schedulingPreferences === null ||
    person.schedulingPreferences === undefined
      ? []
      : preferenceLines(person.schedulingPreferences);
  const label = (value: Date | undefined) =>
    value === undefined
      ? "None"
      : formatCalendarDateLabel(value, zone, "monthDay");
  const close =
    onClose === undefined
      ? []
      : [
          {
            title: "Close",
            role: "secondary" as const,
            onPress: onClose,
            testID: "assign-detail-close",
          },
        ];
  return (
    <View style={styles.root} testID="assign-candidate-detail">
      <ScrollView
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
      >
        <View
          style={{
            flexDirection: "row",
            gap: 16,
            alignItems: "center",
            marginTop: 16,
          }}
        >
          <PersonAvatar
            name={person.fullName}
            size="hero"
            photoUrl={person.photoThumbnailUrl}
            status={presentation.status}
            alsoScheduled={presentation.others.length > 0}
          />
          <View style={{ flex: 1, gap: 4 }}>
            <AppText font="pageTitle">{person.fullName}</AppText>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <HeaderBadge presentation={presentation} />
              {notNotified ? (
                <StatusBadge
                  title="Not notified"
                  tone="neutral"
                  symbol="mail"
                />
              ) : null}
            </View>
            {presentation.others.length > 0 ? (
              <AppText
                font="meta"
                color={colors.statusInfoText}
              >{`Also on ${presentation.others.join(", ")}`}</AppText>
            ) : null}
          </View>
        </View>
        {presentation.declined ? (
          <SurfaceCard>
            <AppText font="sectionLabel">Decline reason</AppText>
            <AppText font="rowDetail">{declineReason}</AppText>
          </SurfaceCard>
        ) : null}
        {presentation.blocked ? (
          <SurfaceCard>
            <AppText font="sectionLabel">Blocked out</AppText>
            <AppText font="rowDetail">{`Planning Center has a blockout for ${formatCalendarDateLabel(date, zone, "weekdayMonthDay")}.`}</AppText>
          </SurfaceCard>
        ) : null}
        <SurfaceCard>
          <AppText font="sectionLabel" color={colors.inkSecondary}>
            Around this plan
          </AppText>
          <DayBars
            large
            days={buildScheduleDays(person.serviceHistory ?? [], date, zone)}
          />
          <AppText font="meta" color={colors.inkSecondary}>
            Tap a bar to see that day.
          </AppText>
        </SurfaceCard>
        {frequency === undefined ? null : (
          <SurfaceCard>
            <AppText font="sectionLabel" color={colors.inkSecondary}>
              Serving
            </AppText>
            <View style={{ flexDirection: "row", gap: 16 }}>
              <View style={{ flex: 1 }}>
                <AppText font="title3" weight="semibold">
                  {frequency.recentServedDays}
                </AppText>
                <AppText font="meta" color={colors.inkSecondary}>
                  Services in the 4 weeks before
                </AppText>
                <AppText
                  font="caption2"
                  color={colors.inkSecondary}
                >{`plus ${rehearsals(frequency.recentRehearsalOnlyDays)}`}</AppText>
              </View>
              <View style={{ flex: 1 }}>
                <AppText font="title3" weight="semibold">
                  {frequency.upcomingServices}
                </AppText>
                <AppText font="meta" color={colors.inkSecondary}>
                  Services in the 4 weeks after
                </AppText>
                <AppText
                  font="caption2"
                  color={colors.inkSecondary}
                >{`plus ${rehearsals(frequency.upcomingRehearsals)}`}</AppText>
              </View>
            </View>
            <AppText font="rowDetail">{`Last served ${label(frequency.lastServedDate)} · Next serving ${label(frequency.nextUpcomingDate)}`}</AppText>
          </SurfaceCard>
        )}
        {presentation.showsTiredness && presentation.tiredness !== undefined ? (
          <SurfaceCard>
            <AppText font="sectionLabel" color={colors.inkSecondary}>
              Tiredness
            </AppText>
            <TirednessMeter tiredness={presentation.tiredness} />
            {groupRankingReasons(person.recommendationReasoning ?? []).map(
              (fact) => (
                <View key={fact.text} style={{ gap: 4 }}>
                  <AppText font="rowDetail">{fact.text}</AppText>
                  {fact.adjustments.map((adjustment) => (
                    <AppText
                      key={adjustment}
                      font="meta"
                      color={colors.statusPendingText}
                    >
                      {adjustment}
                    </AppText>
                  ))}
                </View>
              )
            )}
          </SurfaceCard>
        ) : null}
        {preferences.length === 0 ? null : (
          <SurfaceCard>
            <AppText font="sectionLabel" color={colors.inkSecondary}>
              Planning Center preferences
            </AppText>
            {preferences.map((line) => (
              <AppText key={line} font="rowDetail">
                {line}
              </AppText>
            ))}
          </SurfaceCard>
        )}
        {showsPersonLink ? (
          <PillButton
            title="View Person"
            kind="outline"
            onPress={() => {
              onClose?.();
              router.push(`/people/${person.id}`);
            }}
          />
        ) : null}
        <PillButton
          title="Open in Planning Center"
          kind="outline"
          onPress={() => {
            openPlanningCenterPerson(person.id);
          }}
        />
      </ScrollView>
      <BottomActionBar
        actions={
          presentation.scheduled
            ? [
                {
                  title: `Status: ${presentation.status ?? "pending"}`,
                  role: "secondary",
                  onPress: onStatus,
                  disabled: !canSchedule,
                  testID: "assign-detail-status",
                },
                {
                  title: "Unschedule",
                  role: "destructive",
                  onPress: onRemove,
                  disabled: !canSchedule,
                  testID: "assign-detail-unschedule",
                },
                ...close,
              ]
            : [
                {
                  title: `Add to ${slot.position.name}`,
                  onPress: onAdd,
                  disabled:
                    !canSchedule || presentation.disabledReason !== undefined,
                  isBusy: busy,
                  systemImage: "calendar.badge.plus",
                  testID: "assign-detail-add",
                },
                ...close,
              ]
        }
      />
    </View>
  );
};

/** The same detail as a sheet over the list. */
export const CandidateSheet = (
  props: CandidateDetailProps & { onClose: () => void }
) => (
  <Modal
    visible
    animationType="slide"
    presentationStyle="pageSheet"
    onRequestClose={props.onClose}
  >
    <CandidatePane {...props} />
  </Modal>
);
