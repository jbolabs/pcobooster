import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import {
  songAgainNote,
  wasPlayedBefore,
} from "@pcobooster/planning-center-models/songs-to-learn";
import type { SongToLearn } from "@pcobooster/planning-center-models/songs-to-learn";
import { useRouter } from "expo-router";
import { Fragment, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { useProductClient } from "../../app-shell/queries";
import { useVisibleQuery } from "../../app-shell/visible-queries";
import { CardHeader } from "../../components/card-header";
import { DayLabel, useStacksDay } from "../../components/day-label";
import { Hairline } from "../../components/hairline";
import { LoadingOrOffline } from "../../components/offline";
import { PillButton } from "../../components/pill-button";
import { SkeletonRow } from "../../components/skeleton";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Metrics, Spacing } from "../../design/metrics";
import { useOrgTimeZone } from "../../lib/environment";
import { displayKey, spokenKey } from "../../lib/song-keys";
import { eachKey } from "../plan/brief/brief-page";
import { songHref, songsReads } from "../songs/reads";
import { songPathInPlan } from "../songs/route-context";
import { myScheduleTestIds } from "./routes";
import type { SongsToLearnModel } from "./use-songs-to-learn";

/** Two services' songs are enough to practice; the rest stay a press away, and unread. */
const COLLAPSED_DAYS = 2;

const styles = StyleSheet.create({
  day: {
    alignItems: "baseline",
    flexDirection: "row",
    gap: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xs,
  },
  dayStacked: {
    alignItems: "stretch",
    flexDirection: "column",
    gap: 0,
    paddingVertical: Spacing.md,
  },
  footer: {
    alignItems: "flex-start",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  loading: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm + 2 },
  pressed: { opacity: 0.6 },
  song: {
    alignItems: "baseline",
    flexDirection: "row",
    gap: Spacing.md,
    minHeight: Metrics.minimumTapTarget,
    paddingVertical: Spacing.sm + 2,
  },
  songs: { flex: 1 },
  songsStacked: { flex: 0 },
  text: { flex: 1, gap: Spacing.xxs },
});

const SongRow = ({
  song,
  todayKey,
  onOpen,
}: {
  song: SongToLearn;
  todayKey: string;
  onOpen: () => void;
}) => {
  const timeZone = useOrgTimeZone();
  const { songId, title, keys, date } = song;
  // Someone may not be allowed to read a song's history; the row then says nothing about it.
  const { data: history } = useVisibleQuery({
    ...songsReads.schedule(useProductClient(), songId ?? ""),
    enabled: songId !== null,
  });
  const detail = [
    history === undefined ||
    wasPlayedBefore(history.entries, todayKey, timeZone)
      ? null
      : "Not sung in the past year",
    songAgainNote(song, (day) =>
      formatCalendarDateLabel(day, timeZone, "monthDay")
    ),
  ]
    .filter((part) => part !== null)
    .join(" · ");
  const keyWords = keys.map((key) => eachKey(key, spokenKey)).join(" and ");
  return (
    <Pressable
      accessibilityHint={songId === null ? undefined : "Opens the song"}
      accessibilityLabel={[
        title,
        keyWords === "" ? "" : `Key ${keyWords}`,
        formatCalendarDateLabel(date, timeZone, "weekdayMonthDay"),
        detail,
      ]
        .filter((part) => part !== "")
        .join(", ")}
      accessibilityRole={songId === null ? "text" : "button"}
      disabled={songId === null}
      onPress={onOpen}
      style={({ pressed }) => [styles.song, pressed ? styles.pressed : null]}
      testID={songId === null ? undefined : myScheduleTestIds.song(songId)}
    >
      <View style={styles.text}>
        <AppText font="rowTitle">{title}</AppText>
        {detail === "" ? null : (
          <AppText color={colors.inkSecondary} font="rowDetail" tabular>
            {detail}
          </AppText>
        )}
      </View>
      {keys.length === 0 ? null : (
        <AppText font="rowTitle" weight="semibold">
          {keys.map((key) => eachKey(key, displayKey)).join(", ")}
        </AppText>
      )}
    </Pressable>
  );
};

/** What to practice for the next few services. Absent when their plans have no songs. */
export const SongsToLearn = ({
  model: { days, error, isLoading, planOf, retry },
  todayKey,
}: {
  model: SongsToLearnModel;
  todayKey: string;
}) => {
  const router = useRouter();
  const stacked = useStacksDay();
  const [expanded, setExpanded] = useState(false);
  if (!isLoading && error === null && days.length === 0) {
    return null;
  }
  const listed = expanded ? days : days.slice(0, COLLAPSED_DAYS);
  const total = days.reduce((count, { songs }) => count + songs.length, 0);
  const isCut = listed.length < days.length;
  return (
    <SurfaceCard padding="none">
      <CardHeader
        summary={total === 0 ? null : String(total)}
        title="Songs to learn"
      />
      {isLoading ? (
        <View style={styles.loading}>
          <LoadingOrOffline compact>
            <SkeletonRow detailWidth={120} showsAvatar={false} />
            <SkeletonRow detailWidth={160} showsAvatar={false} />
          </LoadingOrOffline>
        </View>
      ) : null}
      {listed.map(({ dayKey, date, songs }, index) => (
        <Fragment key={dayKey}>
          {index > 0 ? <Hairline color={colors.hairlineSubtle} /> : null}
          <View
            // A row turned back from a stack keeps the stack's sizes, and loses its keys.
            key={stacked ? "stacked" : "beside"}
            style={[styles.day, stacked ? styles.dayStacked : null]}
          >
            <DayLabel date={date} isToday={dayKey === todayKey} />
            <View style={[styles.songs, stacked ? styles.songsStacked : null]}>
              {songs.map((song) => (
                <SongRow
                  key={song.songId ?? song.title}
                  onOpen={() => {
                    router.push(
                      songPathInPlan(
                        songHref(song.songId ?? "", song),
                        planOf(song)
                      )
                    );
                  }}
                  song={song}
                  todayKey={todayKey}
                />
              ))}
            </View>
          </View>
        </Fragment>
      ))}
      {error === null && !isCut ? null : (
        <>
          {listed.length === 0 ? null : (
            <Hairline color={colors.hairlineSubtle} />
          )}
          <View style={styles.footer}>
            {error === null ? null : (
              <>
                <AppText color={colors.inkSecondary} font="rowDetail">
                  {`Couldn’t load every song. ${error}`}
                </AppText>
                <PillButton
                  kind="secondary"
                  onPress={retry}
                  size="small"
                  title="Try again"
                />
              </>
            )}
            {isCut ? (
              <PillButton
                kind="secondary"
                onPress={() => {
                  setExpanded(true);
                }}
                size="small"
                testID={myScheduleTestIds.allSongs}
                title={`Show all ${total}`}
              />
            ) : null}
          </View>
        </>
      )}
    </SurfaceCard>
  );
};
