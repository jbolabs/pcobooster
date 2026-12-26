import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import {
  keyChangeLabel,
  positionForAnyService,
} from "@pcobooster/planning-center-models/plan-leaders";
import type { LedSong } from "@pcobooster/planning-center-models/plan-leaders";
import { keyLabelOf } from "@pcobooster/planning-center-models/plan-overview";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";

import { CardHeader } from "../../components/card-header";
import { Glyph } from "../../components/glyph";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Metrics, Spacing } from "../../design/metrics";
import { useOrgTimeZone } from "../../lib/environment";
import { displayKey, spokenKey } from "../../lib/song-keys";
import type { LedSongs } from "./use-led-songs";
import type { SongsDone } from "./use-songs-done";

const CHECK = 20;

const styles = StyleSheet.create({
  meaning: { paddingBottom: Spacing.lg, paddingHorizontal: Spacing.lg },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.md,
    minHeight: Metrics.minimumTapTarget,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  service: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.md },
  // Wraps at the largest text sizes.
  title: {
    alignItems: "baseline",
    columnGap: Spacing.md,
    flexDirection: "row",
    flexWrap: "wrap",
  },
  titleText: { flexGrow: 1, flexShrink: 1 },
  words: { flex: 1, gap: Spacing.xxs },
});

/** "A to G", or the key it stays in. */
const songKeyLabel = (
  { item, change }: LedSong,
  changes: boolean,
  write: (key: string) => string
): string => {
  if (change === null || !changes) {
    const key = keyLabelOf(item.key);
    return key === null ? "No key" : write(key);
  }
  return keyChangeLabel(item, change, write);
};

const songNote = (
  { led, change, missingKey }: LedSong,
  changes: boolean,
  /** "Aug 16", when they last played or sang it; null when they didn't, or it isn't known. */
  lastService: string | null
): string | null => {
  if (missingKey !== null) {
    return `Last led in ${displayKey(missingKey)}, not one of its keys`;
  }
  if (change !== null && !changes) {
    return `Theirs is ${displayKey(change.to)}`;
  }
  if (led) {
    return null;
  }
  return lastService === null
    ? "Not led"
    : `Not led, last service ${lastService}`;
};

const SongRow = ({
  song,
  form,
  lastService,
}: {
  song: LedSong;
  form: LedSongs;
  lastService: string | null;
}) => {
  const { fontScale } = useWindowDimensions();
  const { id, title } = song.item;
  const changes = form.canChangeKeys && song.change !== null;
  const ticked = changes && form.isTicked(id);
  const note = songNote(song, changes, lastService);
  const words = (
    <View style={styles.words}>
      <View style={styles.title}>
        <AppText font="rowDetail" style={styles.titleText}>
          {title}
        </AppText>
        <AppText
          color={changes ? colors.ink : colors.inkSecondary}
          font="rowDetail"
          weight={changes ? "semibold" : "regular"}
        >
          {songKeyLabel(song, changes, displayKey)}
        </AppText>
      </View>
      {note === null ? null : (
        <AppText color={colors.inkSecondary} font="meta">
          {note}
        </AppText>
      )}
    </View>
  );
  const size = CHECK * Math.max(1, fontScale);
  return changes ? (
    <Pressable
      accessibilityLabel={`${title}, ${songKeyLabel(song, changes, spokenKey)}`}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: ticked }}
      onPress={() => {
        form.turn(id);
      }}
      style={({ pressed }) => [
        styles.row,
        pressed ? { backgroundColor: colors.surfaceHighlight } : null,
      ]}
      testID={`assign-key-${id}`}
    >
      {words}
      <Glyph
        color={ticked ? colors.ink : colors.inkTertiary}
        size={size}
        symbol={ticked ? "success" : "unchecked"}
      />
    </Pressable>
  ) : (
    <View accessible style={styles.row}>
      {words}
    </View>
  );
};

/** The songs someone led in this position, and the keys to change with adding them. */
export const LedSongsCard = ({
  form,
  songsDone,
  positionName,
}: {
  form: LedSongs;
  songsDone: SongsDone;
  positionName: string;
}) => {
  const zone = useOrgTimeZone();
  const lastServices = new Map(
    (songsDone === null || songsDone === "unread" ? [] : songsDone).flatMap(
      ({ songId, last }) =>
        last === null
          ? []
          : [[songId, formatCalendarDateLabel(last, zone, "monthDay")] as const]
    )
  );
  return (
    <SurfaceCard padding="none">
      <CardHeader
        summary={`Led ${form.led} of ${form.songCount}`}
        title="Songs"
      />
      <View>
        {form.songs.map((song, index) => {
          const service = form.serviceOf.get(song.item.id);
          const before = form.songs[index - 1];
          const startsService =
            service !== undefined &&
            (before === undefined ||
              form.serviceOf.get(before.item.id) !== service);
          return (
            <View key={song.item.id}>
              {startsService ? (
                <AppText
                  color={colors.inkSecondary}
                  font="meta"
                  style={styles.service}
                >
                  {service}
                </AppText>
              ) : null}
              <SongRow
                form={form}
                lastService={lastServices.get(song.item.song?.id ?? "") ?? null}
                song={song}
              />
            </View>
          );
        })}
      </View>
      <AppText color={colors.inkSecondary} font="meta" style={styles.meaning}>
        {`“Led” is a song sung while they were ${positionForAnyService(positionName)}, in the past year.`}
      </AppText>
    </SurfaceCard>
  );
};
