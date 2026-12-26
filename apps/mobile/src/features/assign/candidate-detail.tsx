import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { mayLeadSongs } from "@pcobooster/planning-center-models/plan-leaders";
import { groupRankingReasons } from "@pcobooster/planning-center-models/ranking-reasons";
import { buildScheduleDays } from "@pcobooster/planning-center-models/schedule-days";
import type { PersonWithAvailability } from "@pcobooster/planning-center-models/types";
import { useRouter } from "expo-router";
import { Modal, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { BottomActionBar } from "../../components/bottom-action-bar";
import { CardCell, CardCells } from "../../components/card-cells";
import { CardHeader } from "../../components/card-header";
import { PersonAvatar } from "../../components/person-avatar";
import { PillButton } from "../../components/pill-button";
import { StatusBadge } from "../../components/status-badge";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { SheetHeader } from "../plan/editor-sheet";
import { useOpenPlanningCenterPerson } from "../plan/roster-links";
import { TirednessMeter } from "./candidate-row";
import { DayBars } from "./day-bars";
import { LedSongsCard } from "./led-songs-card";
import {
  candidatePresentation,
  keysLabel,
  preferenceLines,
} from "./presentation";
import type { CandidatePresentation, ResolvedSlot } from "./presentation";
import type { LedSongs } from "./use-led-songs";
import type { SongsDone } from "./use-songs-done";

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surfaceCanvas },
  content: { padding: 16, gap: 20 },
  songs: { gap: 12, padding: 16 },
  // Wraps at the largest text sizes.
  song: {
    alignItems: "baseline",
    columnGap: 12,
    flexDirection: "row",
    flexWrap: "wrap",
  },
  songTitle: { flexGrow: 1, flexShrink: 1 },
  tiredness: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    justifyContent: "space-between",
  },
});
const services = (count: number): string =>
  `${count} ${count === 1 ? "service" : "services"}`;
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
/** Each song of the plan, with the day they were last on a plan with it. */
const SongsCard = ({
  slot,
  songs,
  zone,
}: {
  slot: ResolvedSlot;
  songs: SongsDone;
  zone: string;
}) =>
  // Someone who may lead gets the songs they led instead, once those are read.
  songs === null ||
  songs === "unread" ||
  mayLeadSongs(slot.position.name, slot.group.teamName) ? null : (
    <SurfaceCard padding="none">
      <CardHeader title="Last service with each song" />
      <View style={styles.songs}>
        {songs.map(({ songId, title, last }) => (
          <View key={songId} accessible style={styles.song}>
            <AppText font="rowDetail" style={styles.songTitle}>
              {title}
            </AppText>
            <AppText font="rowDetail" color={colors.inkSecondary} tabular>
              {last === null
                ? "Not in a year"
                : formatCalendarDateLabel(last, zone, "monthDay")}
            </AppText>
          </View>
        ))}
      </View>
    </SurfaceCard>
  );

const addLabel = (positionName: string, ledSongs: LedSongs | null): string =>
  ledSongs === null || ledSongs.changes.length === 0
    ? `Add to ${positionName}`
    : `Add and change ${keysLabel(ledSongs.changes.length)}`;

interface CandidateDetailProps {
  person: PersonWithAvailability;
  songsDone: SongsDone;
  ledSongs: LedSongs | null;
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
  songsDone,
  ledSongs,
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
        </SurfaceCard>
        {ledSongs === null ? (
          <SongsCard slot={slot} songs={songsDone} zone={zone} />
        ) : (
          <LedSongsCard
            form={ledSongs}
            positionName={slot.position.name}
            songsDone={songsDone}
          />
        )}
        {frequency === undefined ? null : (
          <SurfaceCard padding="none">
            <CardHeader title="Serving" />
            <CardCells>
              <CardCell
                label="4 weeks before"
                value={services(frequency.recentServedDays)}
                caption={`plus ${rehearsals(frequency.recentRehearsalOnlyDays)}`}
              />
              <CardCell
                label="4 weeks after"
                value={services(frequency.upcomingServices)}
                caption={`plus ${rehearsals(frequency.upcomingRehearsals)}`}
              />
              <CardCell
                label="Last served"
                value={label(frequency.lastServedDate)}
              />
              <CardCell
                label="Next serving"
                value={label(frequency.nextUpcomingDate)}
              />
            </CardCells>
          </SurfaceCard>
        )}
        {presentation.showsTiredness && presentation.tiredness !== undefined ? (
          <SurfaceCard>
            <View style={styles.tiredness}>
              <AppText font="sectionLabel" color={colors.inkSecondary}>
                Tiredness
              </AppText>
              <TirednessMeter tiredness={presentation.tiredness} grows />
            </View>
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
            title="View person"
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
              ]
            : [
                {
                  title: addLabel(slot.position.name, ledSongs),
                  onPress: onAdd,
                  disabled:
                    !canSchedule || presentation.disabledReason !== undefined,
                  isBusy: busy,
                  systemImage: "calendar.badge.plus",
                  testID: "assign-detail-add",
                },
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
    {/* The sheet covers the tab bar, so it measures its own safe area. */}
    <SafeAreaProvider style={styles.root}>
      <SheetHeader title={props.slot.position.name} onClose={props.onClose} />
      <CandidatePane {...props} />
    </SafeAreaProvider>
  </Modal>
);
