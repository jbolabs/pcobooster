import type { SongHistory } from "@pcobooster/contracts/http/songs";
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { songChangeNote } from "@pcobooster/planning-center-models/seen-songs";
import {
  hasLaterChange,
  listsEverySong,
  pastSongNote,
  songAgainNote,
} from "@pcobooster/planning-center-models/songs-to-learn";
import type {
  OwnPlan,
  SongToLearn,
} from "@pcobooster/planning-center-models/songs-to-learn";
import { useRouter } from "expo-router";
import { Fragment, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { useProductClient } from "../../app-shell/queries";
import {
  useVisibleQueries,
  useVisibleQuery,
} from "../../app-shell/visible-queries";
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
import { RemovedSongs } from "../plan/removed-songs";
import { useRememberSongs } from "../plan/use-seen-songs";
import { songHref, songsReads } from "../songs/reads";
import { songPathInPlan } from "../songs/route-context";
import { myScheduleReads } from "./data";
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
  removed: { paddingVertical: Spacing.sm + 2 },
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

/** The person's own plans, once their whole past year is read. */
interface OwnPlans {
  readonly plans: readonly OwnPlan[];
  readonly aheadPlanIds: ReadonlySet<string>;
}

const SongRow = ({
  song,
  history,
  own,
  todayKey,
  onOpen,
}: {
  song: SongToLearn;
  /** Undefined until it is known, or when the person may not read it. */
  history: SongHistory | undefined;
  own: OwnPlans | null;
  todayKey: string;
  onOpen: () => void;
}) => {
  const timeZone = useOrgTimeZone();
  const { songId, title, keys, date } = song;
  const formatDay = (day: Date) =>
    formatCalendarDateLabel(day, timeZone, "monthDay");
  const notes = [
    { text: song.isBackup ? "Backup" : null, changed: false },
    { text: songChangeNote(song.seen), changed: true },
    {
      text: pastSongNote(song, history, own, todayKey, timeZone, formatDay),
      changed: false,
    },
    { text: songAgainNote(song, formatDay), changed: hasLaterChange(song) },
  ].filter(({ text }) => text !== null);
  const keyWords = keys.map((key) => eachKey(key, spokenKey)).join(" and ");
  return (
    <Pressable
      accessibilityHint={songId === null ? undefined : "Opens the song"}
      accessibilityLabel={[
        title,
        keyWords === "" ? "" : `Key ${keyWords}`,
        formatCalendarDateLabel(date, timeZone, "weekdayMonthDay"),
        ...notes.map(({ text }) => text),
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
        {notes.length === 0 ? null : (
          <AppText color={colors.inkSecondary} font="rowDetail" tabular>
            {notes.map(({ text, changed }, index) => (
              <Fragment key={text}>
                {index === 0 ? null : " · "}
                {changed ? (
                  <AppText color={colors.statusPendingText} font="rowDetail">
                    {text}
                  </AppText>
                ) : (
                  text
                )}
              </Fragment>
            ))}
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

/**
 * A day's songs. What the past year says about them arrives late and adds lines, so it waits until
 * all of it is in and the rows move once, not one after the other.
 */
const SongRows = ({
  songs,
  own,
  isReadingOwn,
  todayKey,
  onOpen,
}: {
  songs: readonly SongToLearn[];
  own: OwnPlans | null;
  /** Their past year is still to come. */
  isReadingOwn: boolean;
  todayKey: string;
  onOpen: (song: SongToLearn) => void;
}) => {
  const context = useProductClient();
  // Someone may not be allowed to read a song's history; its row then says nothing about it.
  const histories = useVisibleQueries({
    queries: songs.map(({ songId }) => ({
      ...songsReads.schedule(context, songId ?? ""),
      enabled: songId !== null,
    })),
  });
  const isPastKnown =
    !isReadingOwn && histories.every(({ isLoading }) => !isLoading);
  return songs.map((song, index) => (
    <SongRow
      key={song.songId ?? song.title}
      history={isPastKnown ? histories[index]?.data : undefined}
      onOpen={() => {
        onOpen(song);
      }}
      own={own}
      song={song}
      todayKey={todayKey}
    />
  ));
};

/** What to practice for the next few services. Absent when their plans have no songs. */
export const SongsToLearn = ({
  model: { aheadPlanIds, days, error, isLoading, planOf, plans, retry },
  isOnScreen,
  onTop,
  todayKey,
}: {
  model: SongsToLearnModel;
  /** The card has been scrolled into view, so its marks count as seen. */
  isOnScreen: boolean;
  /** Where the card starts on the page. */
  onTop: (top: number) => void;
  todayKey: string;
}) => {
  const router = useRouter();
  const stacked = useStacksDay();
  const [expanded, setExpanded] = useState(false);
  const listed = expanded ? days : days.slice(0, COLLAPSED_DAYS);
  // One with a song still folded away keeps its marks until that is opened.
  const shown = plans.flatMap(({ planId, allItems, items, removed }) =>
    isOnScreen &&
    !isLoading &&
    allItems !== null &&
    listsEverySong(listed, items, removed)
      ? [{ planId, items: allItems }]
      : []
  );
  useRememberSongs(shown);
  // Someone's own past isn't worth a request until their songs are in view.
  const { data: pastYear, isError } = useVisibleQuery({
    ...myScheduleReads.pastYear(useProductClient()),
    enabled: isOnScreen,
  });
  if (!isLoading && error === null && days.length === 0) {
    return null;
  }
  const own =
    pastYear === undefined ? null : { plans: pastYear.entries, aheadPlanIds };
  const total = days.reduce((count, { songs }) => count + songs.length, 0);
  const isCut = listed.length < days.length;
  return (
    <View
      onLayout={({ nativeEvent }) => {
        onTop(nativeEvent.layout.y);
      }}
    >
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
        {listed.map(({ dayKey, date, songs, removed }, index) => (
          <Fragment key={dayKey}>
            {index > 0 ? <Hairline color={colors.hairlineSubtle} /> : null}
            <View
              // A row turned back from a stack keeps the stack's sizes, and loses its keys.
              key={stacked ? "stacked" : "beside"}
              style={[styles.day, stacked ? styles.dayStacked : null]}
            >
              <DayLabel date={date} isToday={dayKey === todayKey} />
              <View
                style={[styles.songs, stacked ? styles.songsStacked : null]}
              >
                <SongRows
                  isReadingOwn={own === null && !isError}
                  onOpen={(song) => {
                    router.push(
                      songPathInPlan(
                        songHref(song.songId ?? "", song),
                        planOf(song)
                      )
                    );
                  }}
                  own={own}
                  songs={songs}
                  todayKey={todayKey}
                />
                <RemovedSongs songs={removed} style={styles.removed} />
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
    </View>
  );
};
