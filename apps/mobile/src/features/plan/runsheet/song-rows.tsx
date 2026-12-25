import { formatCompactAgo } from "@pcobooster/planning-center-models/song-library";
import type { NearbyPlay } from "@pcobooster/planning-center-models/song-offer";
import type { SongCatalogEntry } from "@pcobooster/planning-center-models/types";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";

import { Glyph } from "../../../components/glyph";
import { AppText } from "../../../design/app-text";
import { colors } from "../../../design/colors";
import { Metrics, Spacing } from "../../../design/metrics";
import { useIsAccessibilitySize } from "../../../design/use-accessibility-size";
import { EditorSection } from "../editor-sheet";

const CHECK_SIZE = 15;

const styles = StyleSheet.create({
  row: {
    alignItems: "center",
    columnGap: Spacing.md,
    flexDirection: "row",
    minHeight: Metrics.minimumTapTarget,
    paddingVertical: Spacing.sm,
  },
  stacked: { alignItems: "flex-start", flexDirection: "column" },
  title: { flex: 1 },
  when: { flexShrink: 1, maxWidth: "45%", textAlign: "right" },
});

export interface SongRowContext {
  planDate: Date;
  planSongIds: ReadonlySet<string>;
  /** Other plans close by that have a song, such as "Midweek, Jan 27". */
  nearbyPlays: ReadonlyMap<string, NearbyPlay>;
}

/** Whether the song is in the plan, else where it is planned nearby, else how long ago it was sung. */
const WhenSung = ({
  song,
  sungAt,
  row: { planDate, planSongIds, nearbyPlays },
  stacked,
}: {
  song: SongCatalogEntry;
  sungAt: Date | null;
  row: SongRowContext;
  stacked: boolean;
}) => {
  const { fontScale } = useWindowDimensions();
  if (planSongIds.has(song.id)) {
    return (
      <View accessible accessibilityLabel="In plan">
        <Glyph
          symbol="checkmark"
          size={CHECK_SIZE * Math.max(1, fontScale)}
          color={colors.inkSecondary}
        />
      </View>
    );
  }
  const nearby = nearbyPlays.get(song.id);
  if (nearby === undefined && sungAt === null) {
    return null;
  }
  return (
    <AppText
      font="meta"
      color={
        nearby === undefined ? colors.inkSecondary : colors.statusPendingText
      }
      style={stacked ? undefined : styles.when}
      tabular
    >
      {nearby?.label ??
        (sungAt === null ? null : formatCompactAgo(sungAt, planDate))}
    </AppText>
  );
};

export const SongRows = ({
  title,
  songs,
  row,
  onSelect,
}: {
  title: string;
  songs: readonly { song: SongCatalogEntry; sungAt: Date | null }[];
  row: SongRowContext;
  onSelect: (song: SongCatalogEntry) => void;
}) => {
  const stacked = useIsAccessibilitySize();
  return songs.length === 0 ? null : (
    <EditorSection title={title}>
      {songs.map(({ song, sungAt }) => (
        <Pressable
          key={`${song.id}-${stacked ? "stacked" : "row"}`}
          accessibilityRole="button"
          testID={`song-palette-row-${song.id}`}
          onPress={() => {
            onSelect(song);
          }}
          style={[styles.row, stacked && styles.stacked]}
        >
          <View style={stacked ? undefined : styles.title}>
            <AppText font="rowTitle">{song.title}</AppText>
            {song.author === "" ? null : (
              <AppText font="meta" color={colors.inkSecondary}>
                {song.author}
              </AppText>
            )}
          </View>
          <WhenSung song={song} sungAt={sungAt} row={row} stacked={stacked} />
        </Pressable>
      ))}
    </EditorSection>
  );
};
