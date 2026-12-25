import {
  activeFirst,
  planningCenterArrangementUrl,
} from "@pcobooster/planning-center-models/song-detail";
import type { UseQueryResult } from "@tanstack/react-query";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import type { NativeStackHeaderItem } from "expo-router";
import { useState } from "react";
import {
  Linking,
  RefreshControl,
  ScrollView,
  Settings,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { usePullToRefresh } from "../../app-shell/connection";
import { useFeatures } from "../../app-shell/features";
import { failureMessage, useProductClient } from "../../app-shell/queries";
import {
  useReadVisibility,
  useVisibleQuery,
} from "../../app-shell/visible-queries";
import { EmptyState } from "../../components/empty-state";
import { InfoBanner } from "../../components/info-banner";
import { LoadingOrOffline, OfflineNotice } from "../../components/offline";
import { PillButton } from "../../components/pill-button";
import { Skeleton } from "../../components/skeleton";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Spacing } from "../../design/metrics";
import { useScreenReader } from "../../lib/use-screen-reader";
import { ClickPlayer, useClick } from "../practice/click-player";
import { PracticeTracks } from "../practice/practice-tracks";
import { usePlayedKey } from "../practice/use-played-key";
import type { PlayedChart } from "../practice/use-played-key";
import {
  chartTargetId,
  chartTargetLabel,
  chartTargets,
  resolveChartTarget,
} from "./chart";
import { fitsTwoColumns } from "./chart-layout";
import { ChartLines } from "./chart-lines";
import {
  CHART_TEXT_SIZE_KEY,
  decodeChartTextSize,
  stepChartTextSize,
} from "./chart-text-size";
import type { ChartTextSize } from "./chart-text-size";
import { songLoadFailure, songLoadFailureCopy } from "./detail";
import type { ChordChartArrangement } from "./detail";
import { songDisplayTitle } from "./library";
import { songChartPdfHref, songFilesHref } from "./preview-reads";
import type { ChordChartSongOutput } from "./reads";
import { songsReads } from "./reads";
import { SET_BAR_HEIGHT, SetBar } from "./set-bar";
import type { SetSong } from "./set-navigation";
import { useKeepAwakeWhile } from "./use-preview-lifecycle";
import { useSetNeighbors } from "./use-set-neighbors";
import { useSongPath } from "./use-song-path";

/** Lines stay a comfortable reading length on iPad. */
const READABLE_WIDTH = 720;
const TWO_COLUMN_WIDTH = 1200;

const styles = StyleSheet.create({
  chart: { flex: 1 },
  center: { flexGrow: 1, justifyContent: "center" },
  content: {
    alignSelf: "center",
    gap: Spacing.lg,
    maxWidth: READABLE_WIDTH,
    paddingBottom: Spacing.huge,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    width: "100%",
  },
  twoColumns: { maxWidth: TWO_COLUMN_WIDTH },
  loading: { gap: Spacing.md, padding: Spacing.lg },
  scroll: { backgroundColor: colors.surfaceCanvas },
});

interface TextSize {
  readonly size: ChartTextSize;
  readonly step: (step: "larger" | "smaller") => void;
}

/** The chart's text size, kept on this device for every chart. */
const useChartTextSize = (): TextSize => {
  const [size, setSize] = useState(() =>
    decodeChartTextSize(Settings.get(CHART_TEXT_SIZE_KEY))
  );
  return {
    size,
    step: (step) => {
      const next = stepChartTextSize(size, step);
      if (next !== null) {
        setSize(next);
        Settings.set({ [CHART_TEXT_SIZE_KEY]: next });
      }
    },
  };
};

const textSizeItems = (textSize: TextSize) => ({
  type: "submenu" as const,
  label: "",
  inline: true,
  // One row of two icons, so the menu fits without scrolling.
  layout: "palette" as const,
  items: [
    {
      step: "larger" as const,
      label: "Larger Text",
      icon: "textformat.size.larger" as const,
    },
    {
      step: "smaller" as const,
      label: "Smaller Text",
      icon: "textformat.size.smaller" as const,
    },
  ].map(({ step, label, icon }) => ({
    type: "action" as const,
    label,
    icon: { type: "sfSymbol" as const, name: icon },
    // Stays open, so the size can be stepped while the chart shows behind it. Never disabled at
    // the end of the range: the open menu closed whenever a step switched an item off or on.
    keepsMenuPresented: true,
    onPress: () => {
      textSize.step(step);
    },
  })),
});

const chartMenu = (
  arrangements: readonly ChordChartArrangement[],
  arrangement: ChordChartArrangement,
  targetId: string,
  songId: string,
  textSize: TextSize,
  played: PlayedChart | null,
  select: (arrangementId: string, target: string | null) => void,
  openPdf: () => void,
  openFiles: () => void
): NativeStackHeaderItem => ({
  type: "menu",
  label: "Chart",
  accessibilityLabel: "Choose the arrangement and key",
  icon: { type: "sfSymbol", name: "key" },
  menu: {
    // Each group keeps its own checkmark; a single-choice menu allows one in all of them.
    multiselectable: true,
    items: [
      // First, so it is in reach however many keys follow.
      textSizeItems(textSize),
      ...(arrangements.length > 1
        ? [
            {
              type: "submenu" as const,
              label: "Arrangement",
              items: arrangements.map((option) => ({
                type: "action" as const,
                label: option.archived
                  ? `${option.name} (archived)`
                  : option.name,
                state:
                  option.id === arrangement.id
                    ? ("on" as const)
                    : ("off" as const),
                onPress: () => {
                  select(option.id, null);
                },
              })),
            },
          ]
        : []),
      {
        type: "submenu" as const,
        label: "",
        inline: true,
        items: chartTargets(arrangement).map((target) => ({
          type: "action" as const,
          label: chartTargetLabel(target),
          state:
            chartTargetId(target) === targetId && played?.inOtherKey !== true
              ? ("on" as const)
              : ("off" as const),
          onPress: () => {
            select(arrangement.id, chartTargetId(target));
          },
        })),
      },
      ...(played?.menuItems ?? []),
      {
        type: "submenu" as const,
        label: "Planning Center",
        icon: { type: "sfSymbol" as const, name: "doc.text" as const },
        items: [
          {
            type: "action" as const,
            label: "Chart PDF",
            icon: { type: "sfSymbol" as const, name: "doc.text" as const },
            onPress: openPdf,
          },
          {
            type: "action" as const,
            label: "Files",
            icon: { type: "sfSymbol" as const, name: "paperclip" as const },
            onPress: openFiles,
          },
          {
            type: "action" as const,
            label: "Open in Planning Center",
            icon: {
              type: "sfSymbol" as const,
              name: "arrow.up.right.square" as const,
            },
            onPress: () => {
              void Linking.openURL(
                planningCenterArrangementUrl(songId, arrangement.id)
              );
            },
          },
        ],
      },
    ],
  },
});

type ChartQuery = UseQueryResult<ChordChartSongOutput>;

const ChartLoading = () => (
  <View
    accessibilityLabel="Loading the chord chart"
    accessible
    style={styles.loading}
  >
    <Skeleton height={14} variant="text" width={120} />
    <Skeleton height={14} variant="text" width={240} />
    <Skeleton height={14} variant="text" width={200} />
    <Skeleton height={14} variant="text" width={260} />
  </View>
);

const ChartFailure = ({ chart }: { chart: ChartQuery }) => {
  const copy = songLoadFailureCopy(songLoadFailure(chart.error));
  return (
    <EmptyState
      actions={
        copy.canRetry ? (
          <PillButton
            kind="secondary"
            onPress={() => {
              void chart.refetch();
            }}
            testID="chart-retry"
            title="Try again"
          />
        ) : undefined
      }
      artwork="alert"
      description={
        copy.canRetry && chart.error !== null
          ? failureMessage(chart.error)
          : copy.message
      }
      title={copy.canRetry ? "The chart didn’t load" : copy.title}
    />
  );
};

const EmptyChart = ({
  songId,
  arrangement,
}: {
  songId: string;
  arrangement: ChordChartArrangement;
}) => (
  <EmptyState
    actions={
      <PillButton
        kind="secondary"
        onPress={() => {
          void Linking.openURL(
            planningCenterArrangementUrl(songId, arrangement.id)
          );
        }}
        symbol="openExternal"
        title="Open in Planning Center"
      />
    }
    artwork="chordChart"
    description={`${arrangement.name} has no lyrics or chords in Planning Center.`}
    title="No chart yet"
  />
);

/** The chart itself, with a note when it couldn't refresh or can't move to the chosen key. */
const ChartReading = ({
  chart,
  arrangement,
  played: { label, reading },
  textSize,
}: {
  chart: ChartQuery;
  arrangement: ChordChartArrangement;
  played: PlayedChart;
  textSize: number;
}) => {
  const window = useWindowDimensions();
  const screenReader = useScreenReader();
  // VoiceOver reads across columns, line by line, so it gets the song in one.
  const twoColumns =
    !screenReader && fitsTwoColumns(window, textSize * window.fontScale);
  return (
    <View style={[styles.content, twoColumns ? styles.twoColumns : null]}>
      <OfflineNotice inset={false} savedAt={chart.dataUpdatedAt} />
      {chart.error === null ? null : (
        <InfoBanner
          action={
            <PillButton
              kind="outline"
              onPress={() => {
                void chart.refetch();
              }}
              size="small"
              title="Retry"
            />
          }
          message={`The chart didn’t refresh, so this is the last one loaded. ${failureMessage(chart.error)}`}
          tone="destructive"
        />
      )}
      <AppText color={colors.inkSecondary} font="meta" testID="chart-target">
        {[
          arrangement.name,
          label,
          ...(arrangement.bpm === null ? [] : [`${arrangement.bpm} bpm`]),
          ...(arrangement.archived ? ["Archived"] : []),
        ].join(" · ")}
      </AppText>
      {reading.note === null ? null : <InfoBanner message={reading.note} />}
      {arrangement.keys.length === 0 ? (
        <InfoBanner message="This arrangement has no key in Planning Center." />
      ) : null}
      <ChartLines
        lines={reading.lines}
        scale={textSize}
        testID="chart-lines"
        twoColumns={twoColumns}
      />
    </View>
  );
};

const ChartBody = ({
  chartsEnabled,
  featuresPending,
  chart,
  arrangement,
  played,
  songId,
  textSize,
}: {
  chartsEnabled: boolean;
  featuresPending: boolean;
  chart: ChartQuery;
  arrangement: ChordChartArrangement | undefined;
  played: PlayedChart | null;
  songId: string;
  textSize: number;
}) => {
  if (featuresPending) {
    return (
      <LoadingOrOffline>
        <ChartLoading />
      </LoadingOrOffline>
    );
  }
  if (!chartsEnabled) {
    return (
      <EmptyState
        artwork="chordChart"
        description="Chord charts aren’t turned on for this account."
        title="Charts unavailable"
      />
    );
  }
  if (chart.data === undefined) {
    return chart.error === null ? (
      <LoadingOrOffline>
        <ChartLoading />
      </LoadingOrOffline>
    ) : (
      <ChartFailure chart={chart} />
    );
  }
  if (arrangement === undefined) {
    return (
      <EmptyState
        artwork="chordChart"
        description="This song has no arrangements in Planning Center yet."
        title="No chart yet"
      />
    );
  }
  return played === null ? (
    <EmptyChart arrangement={arrangement} songId={songId} />
  ) : (
    <ChartReading
      arrangement={arrangement}
      chart={chart}
      played={played}
      textSize={textSize}
    />
  );
};

/**
 * An arrangement's chord chart, read only, for reading at a music stand: its saved Lyrics &
 * Chords in one of its keys (transposed from the key it is written in) or as lyrics. The menu
 * switches arrangement, key, and capo, and opens Planning Center's own PDF of the same chart and
 * the arrangement's files. Opened from a plan, it moves through the plan's songs in order. Behind the
 * `chordCharts` flag.
 */
export const ChordChartScreen = () => {
  const params = useLocalSearchParams<{
    songId: string;
    arrangement?: string;
    target?: string;
    item?: string;
    /** A key to try the song in that the arrangement doesn't have. */
    key?: string;
  }>();
  const { songId } = params;
  const router = useRouter();
  const songPath = useSongPath();
  const context = useProductClient();
  const features = useFeatures();
  const chart = useVisibleQuery({
    ...songsReads.chart(context, songId),
    enabled: features.chordCharts,
  });
  const pull = usePullToRefresh(chart.refetch);
  const textSize = useChartTextSize();
  const visible = useReadVisibility();
  const neighbors = useSetNeighbors(songId, params.item);
  const inSet = neighbors.previous !== null || neighbors.next !== null;

  const arrangements = activeFirst(chart.data?.arrangements ?? []);
  const arrangement =
    arrangements.find((option) => option.id === params.arrangement) ??
    arrangements[0];
  const target =
    arrangement === undefined
      ? null
      : resolveChartTarget(arrangement, params.target);
  const played = usePlayedKey(arrangement, target, params.key, (key) => {
    router.setParams({ key });
  });
  const showsReading = played !== null;
  const { headerItems, playing, stop: handleClickEnd } = useClick(arrangement);

  // A chart on a music stand is read for minutes without a touch.
  useKeepAwakeWhile(visible && showsReading);

  /** Changes the song in place, so Back still returns to the plan. */
  const openSong = (song: SetSong) => {
    router.setParams({
      songId: song.songId,
      arrangement: song.arrangementId ?? undefined,
      target: song.target ?? undefined,
      item: song.itemId,
      key: undefined,
    });
  };

  const select = (arrangementId: string, nextTarget: string | null) => {
    router.setParams({
      arrangement: arrangementId,
      target: nextTarget ?? undefined,
      key: undefined,
    });
  };

  return (
    <>
      <Stack.Screen
        options={{
          title:
            chart.data === undefined
              ? "Chord Chart"
              : songDisplayTitle(chart.data.song.title),
          unstable_headerRightItems: () =>
            arrangement === undefined || target === null
              ? []
              : [
                  ...headerItems,
                  chartMenu(
                    arrangements,
                    arrangement,
                    chartTargetId(target),
                    songId,
                    textSize,
                    played,
                    select,
                    () => {
                      router.push(
                        songPath(
                          songChartPdfHref(
                            songId,
                            arrangement.id,
                            chartTargetId(target)
                          )
                        )
                      );
                    },
                    () => {
                      router.push(
                        songPath(songFilesHref(songId, arrangement.id))
                      );
                    }
                  ),
                ],
        }}
      />
      {playing === null ? null : (
        <ClickPlayer
          click={playing}
          key={arrangement?.id}
          onEnd={handleClickEnd}
        />
      )}
      <SafeAreaProvider>
        {/* Its own safe area ends above the recordings, so the song buttons float over the chart. */}
        <SafeAreaProvider style={styles.chart}>
          <ScrollView
            contentContainerStyle={[
              showsReading ? null : styles.center,
              inSet ? { paddingBottom: SET_BAR_HEIGHT } : null,
            ]}
            contentInsetAdjustmentBehavior="automatic"
            // The next song starts at its first line, not where the last one was left.
            key={params.item ?? songId}
            refreshControl={
              features.chordCharts ? <RefreshControl {...pull} /> : undefined
            }
            style={styles.scroll}
            testID={`chart-${songId}`}
          >
            <ChartBody
              arrangement={arrangement}
              chart={chart}
              chartsEnabled={features.chordCharts}
              featuresPending={features.isPending}
              songId={songId}
              played={played}
              textSize={textSize.size}
            />
          </ScrollView>
          <SetBar neighbors={neighbors} onOpen={openSong} />
        </SafeAreaProvider>
        <PracticeTracks itemId={params.item} songId={songId} />
      </SafeAreaProvider>
    </>
  );
};
