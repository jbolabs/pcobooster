import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { useQueryClient } from "@tanstack/react-query";
import { Fragment } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { useProductClient } from "../../app-shell/queries";
import { useVisibleQuery as useQuery } from "../../app-shell/visible-queries";
import { Glyph } from "../../components/glyph";
import { Hairline } from "../../components/hairline";
import { PersonAvatar } from "../../components/person-avatar";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Spacing } from "../../design/metrics";
import { useAccessibilityTextSize } from "../../design/text-size";
import { useClock, useOrgTimeZone } from "../../lib/environment";
import { loadDateChoices } from "./date-changes";
import type { DateChoice } from "./date-changes";
import { OpenSeatMark } from "./lineup-review";
import { ReadStatus } from "./read-status";
import type { PlanIds } from "./reads";
import type { FilledSpot } from "./replaceable-spot";

const styles = StyleSheet.create({
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.md,
    minHeight: 60,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
  },
  pressed: { backgroundColor: colors.surfaceHighlight },
});

/** Opens the dates someone could have instead of theirs. */
export const ChangeDateRow = ({ onPress }: { onPress: () => void }) => (
  <SurfaceCard padding="none">
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { minHeight: 48 },
        pressed ? styles.pressed : null,
      ]}
    >
      <View style={{ flex: 1 }}>
        <AppText font="rowTitleEmphasized">Change date</AppText>
      </View>
      <Glyph symbol="chevronRight" size={14} color={colors.inkTertiary} />
    </Pressable>
  </SurfaceCard>
);

const DateRow = ({
  choice: {
    date,
    change: { person },
  },
  onPress,
}: {
  choice: DateChoice;
  onPress: () => void;
}) => {
  const zone = useOrgTimeZone();
  const isStacked = useAccessibilityTextSize();
  const day = formatCalendarDateLabel(date, zone, "weekdayMonthDay");
  const who = person === null ? "Open" : `Trade with ${person.name}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${day}, ${who}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed ? styles.pressed : null]}
    >
      {person === null ? (
        <OpenSeatMark />
      ) : (
        <PersonAvatar name={person.name} photoUrl={person.photoThumbnailUrl} />
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <AppText font="rowTitleEmphasized">{day}</AppText>
        <AppText
          font="meta"
          color={colors.inkSecondary}
          numberOfLines={isStacked ? undefined : 1}
        >
          {who}
        </AppText>
      </View>
    </Pressable>
  );
};

/** The dates someone could have instead of theirs, soonest first. */
export const DateChoices = ({
  ids,
  spot,
  personId,
  onChoose,
}: {
  ids: PlanIds;
  spot: FilledSpot;
  personId: string;
  onChoose: (choice: DateChoice) => void;
}) => {
  const context = useProductClient();
  const cache = useQueryClient();
  const clock = useClock();
  const timeZone = useOrgTimeZone();
  const query = useQuery({
    queryKey: [
      context.scope,
      "dateChoices",
      ids.planId,
      spot.position.teamId,
      spot.position.id,
      personId,
    ],
    queryFn: async () =>
      await loadDateChoices(context, cache, ids, spot, personId, {
        now: clock.now(),
        timeZone,
      }),
    // Its parts are cached and kept current by schedule writes; the combined list is not.
    gcTime: 0,
    staleTime: Number.POSITIVE_INFINITY,
  });
  if (query.data === undefined) {
    return (
      <ReadStatus
        error={query.error}
        retry={() => {
          void query.refetch();
        }}
      />
    );
  }
  if (query.data.length === 0) {
    return (
      <AppText
        font="rowDetail"
        color={colors.inkSecondary}
        style={{ paddingHorizontal: Spacing.lg }}
      >
        No other date in the next six weeks
      </AppText>
    );
  }
  return (
    <SurfaceCard padding="none">
      {query.data.map((choice, index) => (
        <Fragment
          key={`${choice.planId}:${choice.change.position.id}:${choice.change.person?.planPersonId ?? "open"}`}
        >
          {index === 0 ? null : (
            <Hairline inset={Spacing.lg + 32 + Spacing.md} />
          )}
          <DateRow
            choice={choice}
            onPress={() => {
              onChoose(choice);
            }}
          />
        </Fragment>
      ))}
    </SurfaceCard>
  );
};
