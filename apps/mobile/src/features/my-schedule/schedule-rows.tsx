import { Button, Host, Image, Menu } from "@expo/ui/swift-ui";
import {
  accessibilityIdentifier,
  accessibilityLabel,
  font,
  foregroundStyle,
  frame,
} from "@expo/ui/swift-ui/modifiers";
import {
  formatCalendarDateLabel,
  formatCalendarDayInTimeZone,
} from "@pcobooster/planning-center-models/calendar";
import { formatDaySpan } from "@pcobooster/planning-center-models/my-schedule";
import type { MyScheduleService } from "@pcobooster/planning-center-models/my-schedule";
import { formatTimeOfDay } from "@pcobooster/planning-center-models/plan-overview";
import { formatPlanDate } from "@pcobooster/planning-center-models/service-plans";
import { Pressable, StyleSheet, View } from "react-native";

import { PillButton } from "../../components/pill-button";
import { AppText } from "../../design/app-text";
import {
  colors,
  resolvedTokenColor,
  useColorVariant,
} from "../../design/colors";
import { Metrics, Spacing } from "../../design/metrics";
import { useIsAccessibilitySize } from "../../design/use-accessibility-size";
import { useClock, useOrgTimeZone } from "../../lib/environment";
import type { MyScheduleEntry } from "./data";
import { myScheduleTestIds } from "./routes";
import type { MyScheduleModel } from "./use-my-schedule";
import { useRowTimes } from "./use-row-times";

const destructive = { role: "destructive" } as const;

const styles = StyleSheet.create({
  actions: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  blockout: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.md,
    minHeight: Metrics.minimumTapTarget + Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + 2,
  },
  entry: {
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  /** The menu's button stands beside what is coming up, and under it at large text. */
  entryBeside: { alignItems: "center", flexDirection: "row" },
  /** A full tap target that leaves the row as tall as Accept and Decline. */
  menuBesideAnswers: { marginVertical: -Spacing.xs },
  open: { gap: Spacing.xxs },
  openBeside: { flex: 1 },
  pressed: { opacity: 0.6 },
  stacked: { alignItems: "flex-start", flexDirection: "column" },
  text: { flex: 1, gap: Spacing.xxs },
  textStacked: { gap: Spacing.xxs },
});

/**
 * Everything but the answer to a request: rarely needed, so one button holds it. The system's menu
 * opens beside its row, which says what would be declined.
 */
const MoreMenu = ({
  entry,
  onDecline,
  onSeparate,
}: {
  entry: MyScheduleEntry;
  /** Null when the row has its own Decline button. */
  onDecline: (() => void) | null;
  /** Gives each position its own row; null with one position. */
  onSeparate: (() => void) | null;
}) => {
  const variant = useColorVariant();
  return onDecline === null && onSeparate === null ? null : (
    <Host
      matchContents
      style={onDecline === null ? styles.menuBesideAnswers : null}
    >
      <Menu
        label={
          <Image
            modifiers={[
              frame({
                alignment: "trailing",
                minHeight: Metrics.minimumTapTarget,
                minWidth: Metrics.minimumTapTarget,
              }),
              font({ textStyle: "body", weight: "semibold" }),
              foregroundStyle(resolvedTokenColor("inkSecondary", variant)),
            ]}
            systemName="ellipsis"
          />
        }
        modifiers={[
          accessibilityLabel(`More for ${entry.serviceTypeName}`),
          accessibilityIdentifier(myScheduleTestIds.more(entry.id)),
        ]}
      >
        {onSeparate === null ? null : (
          <Button
            label={
              onDecline === null ? "Answer separately" : "Decline separately"
            }
            onPress={onSeparate}
          />
        )}
        {onDecline === null ? null : (
          <Button
            {...destructive}
            label="Decline"
            modifiers={[
              accessibilityIdentifier(myScheduleTestIds.decline(entry.id)),
            ]}
            onPress={onDecline}
          />
        )}
      </Menu>
    </Host>
  );
};

/** One service the person is on or asked to be on, answered in place for every position there. */
export const ScheduleEntryRow = ({
  service: entry,
  positions,
  isOnScreen,
  note,
  acceptsAlone,
  onOpen,
  onAccept,
  onDecline,
  onSeparate,
}: MyScheduleService<MyScheduleEntry> & {
  /** Its times are read once it is, one request for each plan. */
  isOnScreen: boolean;
  /** What else is on that day, when it matters to the answer. */
  note: string | null;
  /** The only request, so accepting it is the screen's main button. */
  acceptsAlone: boolean;
  onOpen: () => void;
  onAccept: () => void;
  onDecline: () => void;
  /** Gives each position its own row. */
  onSeparate: () => void;
}) => {
  const timeZone = useOrgTimeZone();
  const isAccessibilitySize = useIsAccessibilitySize();
  const today = formatCalendarDayInTimeZone(useClock().now(), timeZone);
  const day = formatCalendarDayInTimeZone(entry.sortDate, timeZone);
  const isPending = entry.status === "pending";
  const assignments = [
    ...new Set(
      positions.flatMap(({ assignment }) =>
        assignment === "" ? [] : [assignment]
      )
    ),
  ];
  const isJoined = positions.length > 1;
  const more = (
    <MoreMenu
      entry={entry}
      onDecline={isPending ? null : onDecline}
      onSeparate={isJoined ? onSeparate : null}
    />
  );
  const { services, lines } = useRowTimes(
    { service: entry, positions },
    isOnScreen
  );
  const times = services
    .map((time) => formatTimeOfDay(time, timeZone))
    .join(", ");
  // Each of several positions has its own line, and so do the times they share.
  const details = isJoined
    ? [...assignments, times].filter((part) => part !== "")
    : [[...assignments, times].filter((part) => part !== "").join(" · ")];
  return (
    <View
      style={[
        styles.entry,
        isPending || isAccessibilitySize ? null : styles.entryBeside,
      ]}
    >
      <Pressable
        accessibilityHint="Opens the plan"
        accessibilityLabel={[
          entry.serviceTypeName,
          formatPlanDate(entry.sortDate, timeZone),
          times,
          ...assignments,
          ...lines.map(({ text }) => text),
          note,
        ]
          .filter((part) => part !== null && part !== "")
          .join(", ")}
        accessibilityRole="button"
        onPress={onOpen}
        style={({ pressed }) => [
          styles.open,
          isPending || isAccessibilitySize ? null : styles.openBeside,
          pressed ? styles.pressed : null,
        ]}
      >
        <AppText
          color={day === today ? colors.statusInfoText : colors.inkSecondary}
          font="rowDetail"
          tabular
        >
          {formatCalendarDateLabel(entry.sortDate, timeZone, "weekdayMonthDay")}
        </AppText>
        <AppText font="rowTitle">{entry.serviceTypeName}</AppText>
        {details.map((detail) => (
          <AppText
            color={colors.inkSecondary}
            font="rowDetail"
            key={detail}
            tabular
          >
            {detail}
          </AppText>
        ))}
        {lines.map(({ id, text, isNews }) => (
          // A space holds the line, so the row keeps its height as the time arrives.
          <AppText
            color={isNews ? colors.statusPendingText : colors.inkSecondary}
            font="rowDetail"
            key={id}
            tabular
          >
            {text ?? " "}
          </AppText>
        ))}
        {note === null ? null : (
          <AppText color={colors.statusPendingText} font="rowDetail">
            {note}
          </AppText>
        )}
      </Pressable>
      {isPending ? (
        <View style={styles.actions}>
          <PillButton
            kind={acceptsAlone ? "primary" : "secondary"}
            onPress={onAccept}
            testID={myScheduleTestIds.accept(entry.id)}
            title="Accept"
          />
          <PillButton
            kind="plain"
            onPress={onDecline}
            testID={myScheduleTestIds.decline(entry.id)}
            title="Decline"
          />
          {more}
        </View>
      ) : (
        more
      )}
    </View>
  );
};

/** Days the person is away. Planning Center asks which repeats to remove, so those are edited there. */
export const BlockoutRow = ({
  blockout,
  onUnblock,
}: {
  blockout: MyScheduleModel["blockouts"][number];
  onUnblock: () => void;
}) => {
  const isAccessibilitySize = useIsAccessibilitySize();
  const { startsAt, endsAt, timeZone, allDay, repeats, reason } = blockout;
  const detail = [
    allDay
      ? ""
      : `${formatTimeOfDay(startsAt, timeZone)} to ${formatTimeOfDay(endsAt, timeZone)}`,
    repeats ? "Repeats" : "",
    reason,
  ]
    .filter((part) => part !== "")
    .join(" · ");
  return (
    <View
      style={[styles.blockout, isAccessibilitySize ? styles.stacked : null]}
    >
      <View
        accessible
        style={isAccessibilitySize ? styles.textStacked : styles.text}
      >
        <AppText font="rowTitle" tabular>
          {formatDaySpan(blockout)}
        </AppText>
        {detail === "" ? null : (
          <AppText color={colors.inkSecondary} font="rowDetail" tabular>
            {detail}
          </AppText>
        )}
      </View>
      {repeats ? null : (
        <PillButton
          kind="plain"
          onPress={onUnblock}
          size="small"
          testID={myScheduleTestIds.unblock(blockout.id)}
          title="Unblock"
        />
      )}
    </View>
  );
};
