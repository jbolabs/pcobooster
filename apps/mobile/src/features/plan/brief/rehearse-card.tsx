import { rehearseReasons } from "@pcobooster/planning-center-models/rehearse-first";
import type { RehearseSong } from "@pcobooster/planning-center-models/rehearse-first";
import { useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";

import { Glyph } from "../../../components/glyph";
import { AppText } from "../../../design/app-text";
import { colors } from "../../../design/colors";
import { Metrics, Spacing } from "../../../design/metrics";
import { displayKey } from "../../../lib/song-keys";
import { BriefCard } from "./brief-cards";
import { eachKey } from "./brief-page";

const CHEVRON = 13;

const styles = StyleSheet.create({
  divided: {
    borderTopColor: colors.hairlineSubtle,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  newcomers: {
    gap: Spacing.xs,
    paddingBottom: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.md,
    minHeight: Metrics.minimumTapTarget,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + Spacing.xxs,
  },
  text: { flex: 1, gap: Spacing.xxs },
  title: { alignItems: "baseline", flexDirection: "row", gap: Spacing.md },
  titleText: { flex: 1 },
});

const SongText = ({ song }: { song: RehearseSong }) => (
  <View style={styles.text}>
    <View style={styles.title}>
      <AppText font="rowTitleEmphasized" style={styles.titleText}>
        {song.title}
      </AppText>
      {song.key === null ? null : (
        <AppText font="rowTitle" weight="semibold">
          {eachKey(song.key, displayKey)}
        </AppText>
      )}
    </View>
    <AppText color={colors.inkSecondary} font="meta" tabular>
      {rehearseReasons(song)}
    </AppText>
  </View>
);

/** A song with why it needs the time; pressing one with newcomers says who they are. */
const RehearseRow = ({
  song,
  divided,
}: {
  song: RehearseSong;
  divided: boolean;
}) => {
  const [expanded, setExpanded] = useState(false);
  const { fontScale } = useWindowDimensions();
  const divider = divided ? styles.divided : null;
  if (song.newcomers === null) {
    return (
      <View accessible style={[styles.row, divider]}>
        <SongText song={song} />
      </View>
    );
  }
  return (
    <View style={divider}>
      <Pressable
        accessibilityHint="Shows who is new to it"
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => {
          setExpanded(!expanded);
        }}
        style={({ pressed }) => [
          styles.row,
          pressed ? { backgroundColor: colors.surfaceHighlight } : null,
        ]}
        testID={`rehearse-${song.id}`}
      >
        <SongText song={song} />
        <Glyph
          color={colors.inkTertiary}
          size={CHEVRON * Math.max(1, fontScale)}
          symbol={expanded ? "chevronDown" : "chevronRight"}
          weight="semibold"
        />
      </Pressable>
      {expanded ? (
        <View accessible style={styles.newcomers}>
          <AppText color={colors.inkSecondary} font="meta">
            Not scheduled to play or sing it in a year
          </AppText>
          {song.newcomers.people.map(({ personId, name, positions }) => (
            <AppText key={personId} font="rowDetail">
              {name}
              <AppText color={colors.inkSecondary} font="meta">
                {`  ${positions.join(", ")}`}
              </AppText>
            </AppText>
          ))}
        </View>
      ) : null}
    </View>
  );
};

export const RehearseCard = ({ songs }: { songs: readonly RehearseSong[] }) =>
  songs.length === 0 ? null : (
    <BriefCard title="Rehearse first">
      {songs.map((song, index) => (
        <RehearseRow key={song.id} divided={index > 0} song={song} />
      ))}
    </BriefCard>
  );
