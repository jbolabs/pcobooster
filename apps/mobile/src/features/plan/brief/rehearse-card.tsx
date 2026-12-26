import { rehearseReasons } from "@pcobooster/planning-center-models/rehearse-first";
import type {
  Rehearsal,
  RehearseSong,
} from "@pcobooster/planning-center-models/rehearse-first";
import { newToEverySongLabel } from "@pcobooster/planning-center-models/song-newcomers";
import type { Musician } from "@pcobooster/planning-center-models/song-newcomers";
import { useState } from "react";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";

import { Glyph } from "../../../components/glyph";
import { AppText } from "../../../design/app-text";
import { colors } from "../../../design/colors";
import { Metrics, Spacing } from "../../../design/metrics";
import { displayKey } from "../../../lib/song-keys";
import { NewcomerNames } from "../newcomer-names";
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

/** A row that says who is new when it is pressed. */
const NewcomersRow = ({
  people,
  toEverySong = false,
  testID,
  children,
}: {
  people: readonly Musician[];
  toEverySong?: boolean;
  testID: string;
  children: ReactNode;
}) => {
  const [expanded, setExpanded] = useState(false);
  const { fontScale } = useWindowDimensions();
  return (
    <>
      <Pressable
        accessibilityHint="Shows who is new"
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => {
          setExpanded(!expanded);
        }}
        style={({ pressed }) => [
          styles.row,
          pressed ? { backgroundColor: colors.surfaceHighlight } : null,
        ]}
        testID={testID}
      >
        {children}
        <Glyph
          color={colors.inkTertiary}
          size={CHEVRON * Math.max(1, fontScale)}
          symbol={expanded ? "chevronDown" : "chevronRight"}
          weight="semibold"
        />
      </Pressable>
      {expanded ? (
        <View accessible style={styles.newcomers}>
          <NewcomerNames people={people} toEverySong={toEverySong} />
        </View>
      ) : null}
    </>
  );
};

/** The songs that need the time, with why, and who needs it for all of them. */
export const RehearseCard = ({
  rehearsal,
}: {
  rehearsal: Rehearsal | null;
}) => {
  if (rehearsal === null) {
    return null;
  }
  const { songs, newToEverySong } = rehearsal;
  return (
    <BriefCard title="Rehearse first">
      {songs.map((song, index) => (
        <View key={song.id} style={index > 0 ? styles.divided : null}>
          {song.newcomers === null ? (
            <View accessible style={styles.row}>
              <SongText song={song} />
            </View>
          ) : (
            <NewcomersRow
              people={song.newcomers.people}
              testID={`rehearse-${song.id}`}
            >
              <SongText song={song} />
            </NewcomersRow>
          )}
        </View>
      ))}
      {newToEverySong.length === 0 ? null : (
        <View style={songs.length > 0 ? styles.divided : null}>
          <NewcomersRow
            people={newToEverySong}
            testID="rehearse-every-song"
            toEverySong
          >
            <AppText
              color={colors.inkSecondary}
              font="rowDetail"
              style={styles.titleText}
            >
              {newToEverySongLabel(newToEverySong.length)}
            </AppText>
          </NewcomersRow>
        </View>
      )}
    </BriefCard>
  );
};
