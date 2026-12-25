import { planningCenterSongUrl } from "@pcobooster/planning-center-models/song-detail";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import type { NativeStackHeaderItem } from "expo-router";
import type { ReactNode } from "react";
import {
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";

import { useIsOnline, usePullToRefresh } from "../../app-shell/connection";
import { EmptyState } from "../../components/empty-state";
import { LoadingOrOffline, OfflineNotice } from "../../components/offline";
import { PillButton } from "../../components/pill-button";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Spacing } from "../../design/metrics";
import { useToasts } from "../../lib/toasts";
import { AddToPlanButton } from "./add-to-plan";
import { chartTargetId, openingChart } from "./chart";
import { songLoadFailureCopy } from "./detail";
import { songChartHref } from "./reads";
import { copySongTitle } from "./song-actions";
import {
  SongArrangementsSection,
  SongChartCard,
  SongFactsCard,
  SongHeader,
  SongHistorySection,
} from "./song-detail-sections";
import { useSongDetail } from "./use-song-detail";
import type { SongDetailModel } from "./use-song-detail";
import { useSongPath } from "./use-song-path";

/** Content stays readable on iPad instead of stretching across the screen. */
const READABLE_WIDTH = 680;

const styles = StyleSheet.create({
  content: {
    alignSelf: "center",
    gap: Spacing.lg,
    maxWidth: READABLE_WIDTH,
    paddingBottom: Spacing.huge,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xs,
    width: "100%",
  },
  failure: { flexGrow: 1, justifyContent: "center" },
  scroll: { backgroundColor: colors.surfaceCanvas },
});

const headerItems = (
  model: SongDetailModel,
  openChart: () => void,
  onCopyError: () => void
): NativeStackHeaderItem[] => [
  ...(model.chartsEnabled
    ? [
        {
          type: "button" as const,
          label: "Chord chart",
          accessibilityLabel: "Chord chart",
          icon: { type: "sfSymbol" as const, name: "doc.richtext" as const },
          onPress: openChart,
        },
      ]
    : []),
  {
    type: "menu",
    label: "More",
    icon: { type: "sfSymbol", name: "ellipsis" },
    menu: {
      // An action isn't a choice: a single-choice menu ticks the last one used.
      multiselectable: true,
      items: [
        ...(model.title === null
          ? []
          : [
              {
                type: "action" as const,
                label: "Copy title",
                icon: {
                  type: "sfSymbol" as const,
                  name: "doc.on.doc" as const,
                },
                onPress: () => {
                  copySongTitle(model.title ?? "", onCopyError);
                },
              },
            ]),
        {
          type: "action",
          label: "Open in Planning Center",
          icon: { type: "sfSymbol", name: "arrow.up.right.square" },
          onPress: () => {
            void Linking.openURL(planningCenterSongUrl(model.songId));
          },
        },
      ],
    },
  },
];

/** The song's facts, or why they didn't load. `heading` titles it where no bar does. */
const SongDetailBody = ({
  model,
  heading,
  onBack,
}: {
  model: SongDetailModel;
  heading?: ReactNode;
  /** Leaves a song that failed to load, when the list isn't already beside it. */
  onBack?: () => void;
}) => {
  const pull = usePullToRefresh(model.refresh);
  const online = useIsOnline();
  const savedAt = Math.max(
    model.history.dataUpdatedAt,
    model.chart.dataUpdatedAt,
    model.options.dataUpdatedAt
  );
  if (model.failure !== null) {
    const copy = songLoadFailureCopy(model.failure);
    return (
      <ScrollView
        contentContainerStyle={styles.failure}
        contentInsetAdjustmentBehavior="automatic"
        style={styles.scroll}
        testID="song-failure"
      >
        <EmptyState
          actions={
            <View style={{ gap: Spacing.sm }}>
              {copy.canRetry ? (
                <PillButton
                  onPress={() => {
                    model.retryAll();
                  }}
                  testID="song-retry"
                  title="Try again"
                />
              ) : null}
              {onBack === undefined ? null : (
                <PillButton
                  kind="secondary"
                  onPress={onBack}
                  title="Back to Songs"
                />
              )}
            </View>
          }
          artwork="alert"
          description={copy.message}
          title={copy.title}
        />
      </ScrollView>
    );
  }
  if (!online && savedAt === 0) {
    return (
      <ScrollView
        contentContainerStyle={styles.failure}
        contentInsetAdjustmentBehavior="automatic"
        style={styles.scroll}
        testID="song-offline"
      >
        <LoadingOrOffline>{null}</LoadingOrOffline>
      </ScrollView>
    );
  }
  return (
    <ScrollView
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={<RefreshControl {...pull} />}
      style={styles.scroll}
      testID={`song-detail-${model.songId}`}
    >
      {heading}
      <OfflineNotice inset={false} savedAt={savedAt} />
      <SongHeader model={model} />
      <AddToPlanButton model={model} />
      <SongFactsCard model={model} />
      <SongChartCard model={model} />
      <SongArrangementsSection model={model} />
      <SongHistorySection model={model} />
    </ScrollView>
  );
};

/** A song beside the library on iPad. Mount it with the song's id as its key. */
export const SongDetailPane = ({ songId }: { songId: string }) => {
  const model = useSongDetail(songId);
  return (
    <SongDetailBody
      heading={
        <AppText accessibilityRole="header" font="heroTitle">
          {model.title ?? "Song"}
        </AppText>
      }
      model={model}
    />
  );
};

/**
 * One song's facts (Swift `SongDetailView`): writers and themes, when it was last and next
 * sung, how often, its keys, its arrangements, every plan with it over the past year, and with
 * the `chordCharts` flag its chart. Facts only, never suggestions. Reachable without the flag
 * (from a link or the run sheet); chart parts hide when it is off. Pull to refresh.
 */
export const SongDetailScreen = () => {
  const { songId, arrangement, keyId } = useLocalSearchParams<{
    songId: string;
    arrangement?: string;
    keyId?: string;
  }>();
  const model = useSongDetail(songId, {
    arrangementId: arrangement ?? null,
    keyId: keyId ?? null,
  });
  const router = useRouter();
  const songPath = useSongPath();
  const toasts = useToasts();
  const openChart = () => {
    const shown = openingChart(model.chartArrangements, model.openedIn);
    router.push(
      songPath(
        shown === null
          ? songChartHref(songId, arrangement ?? model.chartArrangements[0]?.id)
          : songChartHref(
              songId,
              shown.arrangement.id,
              chartTargetId(shown.target)
            )
      )
    );
  };
  return (
    <>
      <Stack.Screen
        options={{
          title: model.title ?? "Song",
          headerLargeTitleEnabled: true,
          headerLargeTitleShadowVisible: false,
          headerTransparent: true,
          unstable_headerRightItems: () =>
            headerItems(model, openChart, () => {
              toasts.showError("Couldn’t copy the song title.");
            }),
        }}
      />
      <SongDetailBody
        model={model}
        onBack={() => {
          router.dismissTo("/songs");
        }}
      />
    </>
  );
};
