import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import {
  blockoutEffects,
  formatDayKey,
  formatDaySpan,
  joinPositions,
  spanDayCount,
} from "@pcobooster/planning-center-models/my-schedule";
import type { DaySpan } from "@pcobooster/planning-center-models/my-schedule";
import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";

import { PillButton } from "../../components/pill-button";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Metrics, Radius, Spacing } from "../../design/metrics";
import { fontSize } from "../../design/typography";
import type { MyScheduleEntry } from "./data";
import { myScheduleTestIds } from "./routes";

const MAX_REASON_LENGTH = 255;

const styles = StyleSheet.create({
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  effects: { gap: Spacing.xxs },
  input: {
    backgroundColor: colors.surfaceMuted,
    borderCurve: "continuous",
    borderRadius: Radius.control,
    color: colors.ink,
    fontSize: fontSize("body"),
    minHeight: Metrics.minimumTapTarget,
    paddingHorizontal: Spacing.md,
  },
  panel: { gap: Spacing.md, paddingTop: Spacing.md },
});

const Effects = ({
  title,
  entries,
  orgTimeZone,
}: {
  title: string;
  entries: readonly MyScheduleEntry[];
  orgTimeZone: string;
}) =>
  entries.length === 0 ? null : (
    <View style={styles.effects}>
      <AppText font="rowDetail" weight="medium">
        {title}
      </AppText>
      {entries.map((entry) => (
        <AppText color={colors.inkSecondary} font="rowDetail" key={entry.id}>
          {`${formatDayKey(formatCalendarDayInTimeZone(entry.sortDate, orgTimeZone))} · ${entry.serviceTypeName}`}
        </AppText>
      ))}
    </View>
  );

/** Blocks the picked days, naming first what Planning Center will decline because of it. */
export const BlockPanel = ({
  picked,
  entries,
  orgTimeZone,
  isSaving,
  onBlock,
  onCancel,
}: {
  picked: DaySpan;
  entries: readonly MyScheduleEntry[];
  orgTimeZone: string;
  isSaving: boolean;
  onBlock: (reason: string | undefined) => void;
  onCancel: () => void;
}) => {
  const [reason, setReason] = useState("");
  const effects = blockoutEffects(picked, entries, orgTimeZone);
  const declined = joinPositions(effects.declined).map(
    ({ service }) => service
  );
  const kept = joinPositions(effects.kept).map(({ service }) => service);
  const days = spanDayCount(picked);
  return (
    <View style={styles.panel}>
      <AppText accessibilityLiveRegion="polite" font="cardTitle">
        {formatDaySpan(picked)}
      </AppText>
      <Effects
        entries={declined}
        orgTimeZone={orgTimeZone}
        title={
          declined.length === 1
            ? "This declines a request"
            : `This declines ${declined.length} requests`
        }
      />
      <Effects
        entries={kept}
        orgTimeZone={orgTimeZone}
        title="You’ll still be serving"
      />
      <TextInput
        accessibilityLabel="Reason"
        maxLength={MAX_REASON_LENGTH}
        onChangeText={setReason}
        placeholder="Reason, if you want to share one"
        placeholderTextColor={colors.inkTertiary}
        returnKeyType="done"
        style={styles.input}
        testID={myScheduleTestIds.reason}
        value={reason}
      />
      <View style={styles.buttons}>
        <PillButton
          disabled={isSaving}
          onPress={() => {
            onBlock(reason.trim() || undefined);
          }}
          testID={myScheduleTestIds.block}
          title={days === 1 ? "Block day" : `Block ${days} days`}
        />
        <PillButton
          disabled={isSaving}
          kind="secondary"
          onPress={onCancel}
          title="Cancel"
        />
      </View>
    </View>
  );
};
