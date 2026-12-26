import { useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { Pressable, StyleSheet, View } from "react-native";

import { useProductClient } from "../../app-shell/queries";
import { useVisibleReadSignal } from "../../app-shell/visible-queries";
import { showActionSheet } from "../../components/action-sheet";
import { Hairline } from "../../components/hairline";
import { PersonAvatar } from "../../components/person-avatar";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { playHaptic } from "../../design/haptics";
import { Metrics, Spacing } from "../../design/metrics";
import { useAccessibilityTextSize } from "../../design/text-size";
import { useToasts } from "../../lib/toasts";
import { useOpenPlanningCenterPerson } from "../plan/roster-links";
import { describeRoles, SEPARATOR } from "./dashboard";
import type { PeopleRow } from "./dashboard";
import { useOpenPerson } from "./person-selection";
import { prefetchPerson } from "./reads";
import { peopleTestIds } from "./routes";
import {
  describePersonTiredness,
  describeSignal,
  formatWeekdayDayKey,
  isListSignal,
} from "./team-health";
import type { PersonSignal } from "./team-health";
import { PersonTiredness } from "./tiredness";
import type { RosterPerson } from "./types";

/** Hairlines start under the name, past the avatar. */
const AVATAR_INSET = Spacing.lg + 32 + Spacing.md;

const styles = StyleSheet.create({
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.md,
    minHeight: Metrics.minimumTapTarget + Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + 2,
  },
  text: { flex: 1, gap: Spacing.xxs },
});

/** "Next Sun, Oct 11", or where their schedule stands. */
const scheduleLine = (row: PeopleRow): string => {
  if (row.member === null) {
    return row.loading ? "Loading schedule…" : "Schedule not loaded";
  }
  const { lastServedOn, nextServingOn } = row.member.rhythm;
  if (nextServingOn !== null) {
    return `Next ${formatWeekdayDayKey(nextServingOn)}`;
  }
  return lastServedOn === null
    ? "Not served in 6 months"
    : `Last served ${formatWeekdayDayKey(lastServedOn)}`;
};

/** Show details, or Open in Planning Center, from a long press; loads their month ahead. */
const usePersonActions = () => {
  const context = useProductClient();
  const cache = useQueryClient();
  const readSignal = useVisibleReadSignal();
  const openPlanningCenter = useOpenPlanningCenterPerson();
  const toasts = useToasts();
  const { open, selectedId } = useOpenPerson();
  const copyName = async (name: string) => {
    try {
      await Clipboard.setStringAsync(name);
      playHaptic("success");
    } catch {
      toasts.showError("Couldn’t copy the name. Try again.");
    }
  };
  return {
    open,
    selectedId,
    showActions: (person: RosterPerson) => {
      void prefetchPerson(context, cache, person.id, readSignal());
      showActionSheet(
        {
          title: person.name,
          options: [
            "Cancel",
            "Show details",
            "Open in Planning Center",
            "Copy name",
          ],
          cancelButtonIndex: 0,
        },
        (index) => {
          if (index === 1) {
            open(person.id);
          } else if (index === 2) {
            openPlanningCenter(person.id);
          } else if (index === 3) {
            void copyName(person.name);
          }
        }
      );
    },
  };
};

/**
 * A person in the list: avatar, name, when they serve next with anything worth a look, and how
 * tired they are. Tapping opens them; a long press offers actions.
 */
export const PersonListRow = ({
  row,
  signals,
  detail,
  separated,
}: {
  row: PeopleRow;
  signals: readonly PersonSignal[];
  /** Draws the inset hairline above it (every row after the first). */
  separated: boolean;
  /** Replaces the schedule line and the tiredness score (the month view shows the day's commitment). */
  detail?: string;
}) => {
  const actions = usePersonActions();
  const stacked = useAccessibilityTextSize();
  const { person } = row;
  const selected = actions.selectedId === person.id;
  const roles = describeRoles(person, row.member);
  const line = [
    detail ?? scheduleLine(row),
    ...signals.flatMap((signal) =>
      isListSignal(signal) ? [describeSignal(signal).label] : []
    ),
  ].join(SEPARATOR);
  const days = detail === undefined ? row.member?.tirednessDays : undefined;
  const tiredness =
    days === undefined ? "" : `Tiredness ${describePersonTiredness(days)}`;
  return (
    <View>
      {separated ? (
        <Hairline color={colors.hairlineSubtle} inset={AVATAR_INSET} />
      ) : null}
      <Pressable
        accessibilityHint="Shows their serving, month, and blockouts"
        accessibilityLabel={[person.name, roles, line, tiredness]
          .filter((part) => part !== "")
          .join(", ")}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        onLongPress={() => {
          actions.showActions(person);
        }}
        onPress={() => {
          actions.open(person.id);
        }}
        style={({ pressed }) => [
          styles.row,
          pressed || selected
            ? { backgroundColor: colors.surfaceHighlight }
            : null,
        ]}
        testID={peopleTestIds.row(person.id)}
      >
        <PersonAvatar name={person.name} photoUrl={person.photoThumbnailUrl} />
        <View style={styles.text}>
          <AppText color={colors.ink} font="rowTitle" numberOfLines={1}>
            {person.name}
          </AppText>
          <AppText
            color={colors.inkSecondary}
            font="meta"
            numberOfLines={2}
            tabular
          >
            {line}
          </AppText>
          {stacked && tiredness !== "" ? (
            <AppText color={colors.inkSecondary} font="meta" tabular>
              {tiredness}
            </AppText>
          ) : null}
        </View>
        {days === undefined || stacked ? null : <PersonTiredness days={days} />}
      </Pressable>
    </View>
  );
};
