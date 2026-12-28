import { buildScheduleDays } from "@pcobooster/planning-center-models/schedule-days";
import { songsDoneLabel } from "@pcobooster/planning-center-models/songs-done";
import type { PersonWithAvailability } from "@pcobooster/planning-center-models/types";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";

import { Glyph } from "../../components/glyph";
import { PersonAvatar } from "../../components/person-avatar";
import { AppText } from "../../design/app-text";
import { colors, tokenColor } from "../../design/colors";
import { Spacing } from "../../design/metrics";
import { scheduleStatusLabel, toneColors } from "../../design/status";
import { useAccessibilityTextSize } from "../../design/text-size";
import { unbroken } from "../../lib/unbroken";
import { DayBars } from "./day-bars";
import type {
  CandidatePresentation,
  TirednessPresentation,
} from "./presentation";
import type { SongsDone } from "./use-songs-done";

const styles = StyleSheet.create({
  row: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md },
  main: { flexDirection: "row", alignItems: "center", gap: 12 },
  mainStacked: { alignItems: "stretch", flexDirection: "column", gap: 12 },
  controls: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    justifyContent: "flex-end",
  },
  identityStacked: { flexDirection: "row", alignItems: "center", gap: 12 },
  identity: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  facts: { flex: 1, gap: 2 },
  button: {
    height: 36,
    width: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  blocked: {
    position: "absolute",
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: tokenColor("destructive", 0.24),
  },
  status: {
    flexDirection: "row",
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
    minHeight: 32,
    paddingVertical: 4,
    alignItems: "center",
    backgroundColor: colors.surfaceMuted,
  },
});
const METER_WIDTH = 60;
/** How tired they are, 0 to 100, with a bar that fills as they serve more. */
export const TirednessMeter = ({
  tiredness: { value, label, tone },
  grows = false,
}: {
  tiredness: TirednessPresentation;
  /** Widens with the text size, for a meter with a line to itself. */
  grows?: boolean;
}) => {
  const { fontScale } = useWindowDimensions();
  const width = METER_WIDTH * (grows ? Math.max(1, fontScale) : 1);
  return (
    <View style={{ gap: 4, alignItems: "flex-end", width }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 3 }}>
        <AppText
          font="callout"
          weight="semibold"
          color={tone === "confirmed" ? colors.ink : toneColors[tone].text}
          tabular
          numberOfLines={1}
        >
          {value}
        </AppText>
        <AppText font="caption2" color={colors.inkSecondary} numberOfLines={1}>
          {label}
        </AppText>
      </View>
      <View
        style={{
          width,
          height: 4,
          backgroundColor: colors.surfaceMuted,
          borderRadius: 2,
        }}
      >
        <View
          style={{
            width: (width * value) / 100,
            height: 4,
            backgroundColor: toneColors[tone].meter,
            borderRadius: 2,
          }}
        />
      </View>
    </View>
  );
};

interface CandidateRowProps {
  person: PersonWithAvailability;
  presentation: CandidatePresentation;
  songsDone: SongsDone;
  date: Date;
  zone: string;
  history: boolean;
  /** Their assignment here has a prepared, unsent scheduling email. */
  notNotified: boolean;
  canSchedule: boolean;
  busy: boolean;
  /** Shown beside the list. */
  selected: boolean;
  onDetails: () => void;
  onAdd: () => void;
  onStatus: () => void;
}
const unavailableOf = (presentation: CandidatePresentation): boolean =>
  presentation.blocked || presentation.declined;

/**
 * What to know before adding them (other positions on this plan, preferences it goes
 * against), then when they last and next serve.
 */
const CandidateFacts = ({
  presentation: { alsoOn, conflicts, served },
}: Pick<CandidateRowProps, "presentation">) => {
  const notes = [
    ...alsoOn.map((text) => ({ text, color: colors.statusInfoText })),
    ...conflicts.map((text) => ({ text, color: colors.statusPendingText })),
  ];
  return (
    <>
      {notes.length === 0 ? null : (
        <AppText font="meta" numberOfLines={2}>
          {notes.map(({ text, color }, index) => (
            <AppText key={text} font="meta" color={color}>
              {index === 0 ? text : ` · ${text}`}
            </AppText>
          ))}
        </AppText>
      )}
      {served.length === 0 ? null : (
        <AppText font="meta" color={colors.inkSecondary} numberOfLines={2}>
          {served.map(unbroken).join(" · ")}
        </AppText>
      )}
    </>
  );
};

/** Avatar with their slot status, the name, and the facts under it. */
const CandidateIdentity = ({
  person,
  presentation,
  songsDone,
  selected,
  onDetails,
}: Pick<
  CandidateRowProps,
  "person" | "presentation" | "selected" | "songsDone" | "onDetails"
>) => {
  const songs =
    songsDone === null || songsDone === "unread"
      ? null
      : songsDoneLabel(songsDone);
  const unavailable = unavailableOf(presentation);
  const stacked = useAccessibilityTextSize();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={person.fullName}
      accessibilityState={{ selected }}
      accessibilityValue={songs === null ? undefined : { text: songs }}
      accessibilityHint="Shows their history and ranking"
      onPress={onDetails}
      style={stacked ? styles.identityStacked : styles.identity}
    >
      <View style={{ opacity: unavailable ? 0.7 : 1 }}>
        <PersonAvatar
          name={person.fullName}
          size="large"
          photoUrl={person.photoThumbnailUrl}
          status={presentation.status}
          alsoScheduled={presentation.others.length > 0}
        />
        {presentation.blocked ? <View style={styles.blocked} /> : null}
      </View>
      <View style={styles.facts}>
        <AppText
          font="rowTitleEmphasized"
          numberOfLines={stacked ? 2 : 1}
          color={unavailable ? colors.inkSecondary : colors.ink}
          style={unavailable ? { textDecorationLine: "line-through" } : null}
        >
          {person.fullName}
        </AppText>
        {/* Its line is there while the count is read, so the rows below don't move. */}
        {songsDone === null ? null : (
          <AppText font="meta" color={colors.inkSecondary} tabular>
            {songs ?? " "}
          </AppText>
        )}
        <CandidateFacts presentation={presentation} />
      </View>
    </Pressable>
  );
};

/**
 * Their status pill once they're on the slot (with the unsent envelope), Blocked or Declined
 * when they can't be added, otherwise Add.
 */
const CandidateAction = ({
  person,
  presentation,
  notNotified,
  canSchedule,
  busy,
  onAdd,
  onStatus,
}: Omit<
  CandidateRowProps,
  "date" | "zone" | "history" | "songsDone" | "onDetails"
>) => {
  if (presentation.scheduled) {
    const status = presentation.status ?? "pending";
    return (
      <>
        {notNotified ? (
          <Glyph
            symbol="mail"
            size={15}
            color={colors.inkSecondary}
            accessibilityLabel="Not notified yet"
          />
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Status for ${person.fullName}`}
          accessibilityValue={{ text: scheduleStatusLabel[status] }}
          testID={`assign-status-${person.id}-${status}`}
          onPress={onStatus}
          style={styles.status}
          disabled={!canSchedule}
        >
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: toneColors[status].color,
            }}
          />
          <AppText font="subheadline" weight="medium" numberOfLines={1}>
            {scheduleStatusLabel[status]}
          </AppText>
        </Pressable>
      </>
    );
  }
  if (unavailableOf(presentation)) {
    return (
      <AppText
        font="subheadline"
        weight="medium"
        numberOfLines={1}
        color={
          presentation.blocked
            ? colors.statusPendingText
            : colors.statusDeclinedText
        }
      >
        {presentation.blocked ? "Blocked" : "Declined"}
      </AppText>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        busy ? `Adding ${person.fullName}` : `Add ${person.fullName}`
      }
      accessibilityHint={presentation.disabledReason}
      testID={`assign-add-${person.id}`}
      hitSlop={6}
      onPress={onAdd}
      disabled={
        !canSchedule || presentation.disabledReason !== undefined || busy
      }
      style={[
        styles.button,
        {
          opacity:
            busy || (canSchedule && presentation.disabledReason === undefined)
              ? 1
              : 0.4,
        },
      ]}
    >
      {busy ? (
        <ActivityIndicator size="small" />
      ) : (
        <Glyph symbol="add" size={15} color={colors.ink} />
      )}
    </Pressable>
  );
};

export const CandidateRow = (props: CandidateRowProps) => {
  const { person, presentation, date, zone, history, onDetails } = props;
  const stacked = useAccessibilityTextSize();
  return (
    <View testID={`candidate-${person.id}`} style={styles.row}>
      <View
        key={stacked ? "stacked" : "beside"}
        style={[styles.main, stacked ? styles.mainStacked : null]}
      >
        <CandidateIdentity
          person={person}
          presentation={presentation}
          songsDone={props.songsDone}
          selected={props.selected}
          onDetails={onDetails}
        />
        <View style={styles.controls}>
          {presentation.showsTiredness &&
          !presentation.scheduled &&
          presentation.tiredness !== undefined ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Tiredness ${presentation.tiredness.value}, ${presentation.tiredness.label}. See why`}
              style={{ paddingHorizontal: 4 }}
              onPress={onDetails}
            >
              <TirednessMeter
                tiredness={presentation.tiredness}
                grows={stacked}
              />
            </Pressable>
          ) : null}
          <CandidateAction {...props} />
        </View>
      </View>
      {history && person.serviceHistory !== undefined ? (
        <View style={{ marginTop: 8 }}>
          <DayBars
            showsDates={false}
            days={buildScheduleDays(person.serviceHistory, date, zone)}
          />
        </View>
      ) : null}
    </View>
  );
};
