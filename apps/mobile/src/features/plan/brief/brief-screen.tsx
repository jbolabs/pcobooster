import {
  briefClockLabel,
  briefOrder,
  briefTeams,
  briefTimes,
} from "@pcobooster/planning-center-models/plan-brief";
import { Stack, useRouter } from "expo-router";
import { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";

import { useFeatures } from "../../../app-shell/features";
import { EmptyState } from "../../../components/empty-state";
import { OfflineNotice } from "../../../components/offline";
import { AppText } from "../../../design/app-text";
import { colors } from "../../../design/colors";
import { Spacing } from "../../../design/metrics";
import { useToasts } from "../../../lib/toasts";
import { songChartHref } from "../../songs/reads";
import { useSongPath } from "../../songs/use-song-path";
import { ReadStatus } from "../read-status";
import {
  BriefCard,
  BriefOrder,
  BriefTeams,
  BriefTimes,
  CardBody,
} from "./brief-cards";
import type { Brief } from "./brief-page";
import { shareBrief } from "./share-brief";
import { useBrief } from "./use-brief";

/** One read's place in the brief until it answers. */
const Pending = ({
  error,
  retry,
}: {
  error: Error | null;
  retry: () => void;
}) => (
  <CardBody>
    <ReadStatus error={error} retry={retry} />
  </CardBody>
);

/** Shares the brief as a PDF; null until there is a whole brief to share. */
const useShareBrief = (
  brief: Brief | null,
  timeZone: string,
  scope: string
) => {
  const toasts = useToasts();
  const [sharing, setSharing] = useState(false);
  if (brief === null || sharing) {
    return null;
  }
  return () => {
    setSharing(true);
    void (async () => {
      try {
        if (!(await shareBrief(brief, timeZone, scope))) {
          toasts.showError("Sharing isn’t available on this device.");
        }
      } catch {
        toasts.showError("Couldn’t share this brief.");
      }
      setSharing(false);
    })();
  };
};

/**
 * Everything someone who steps in late to lead needs, read-only and in one place: the times,
 * the order with its keys and cues, and the team. Share sends it as a one-page PDF.
 */
export const PlanBriefScreen = () => {
  const {
    scope,
    timeZone,
    header,
    plan,
    times,
    items,
    groups,
    brief,
    refreshing,
    onRefresh,
  } = useBrief();
  const router = useRouter();
  const songPath = useSongPath();
  const { chordCharts } = useFeatures();
  const share = useShareBrief(brief, timeZone, scope);

  const openChart = (itemId: string) => {
    const item = items.data?.find(({ id }) => id === itemId);
    if (item !== undefined && item.song !== null) {
      router.push(
        songPath(
          songChartHref(
            item.song.id,
            item.arrangement?.id,
            item.key === null ? null : `key-${item.key.id}`,
            itemId
          )
        )
      );
    }
  };
  const options = {
    title: "Brief",
    headerStyle: { backgroundColor: colors.surfaceCanvas },
    unstable_headerRightItems: () => [
      {
        type: "button" as const,
        label: "Share",
        accessibilityLabel: "Share the brief as a PDF",
        icon: {
          type: "sfSymbol" as const,
          name: "square.and.arrow.up" as const,
        },
        disabled: share === null,
        onPress: () => {
          share?.();
        },
      },
    ],
  };
  if (plan.data === null) {
    return (
      <>
        <Stack.Screen options={{ title: "Brief" }} />
        <EmptyState
          artwork="plan"
          description="This plan could not be loaded."
          title="Plan unavailable"
        />
      </>
    );
  }
  return (
    <>
      <Stack.Screen options={options} />
      <ScrollView
        contentContainerStyle={{
          gap: Spacing.lg,
          padding: Spacing.lg,
          paddingBottom: Spacing.xxxl,
        }}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={
          <RefreshControl
            onRefresh={onRefresh}
            refreshing={refreshing}
            tintColor={colors.inkSecondary}
          />
        }
        style={{ backgroundColor: colors.surfaceCanvas }}
        testID="plan-brief"
      >
        <View style={{ gap: Spacing.xxs }}>
          <AppText font="pageTitle">{header.title}</AppText>
          <AppText color={colors.inkSecondary} font="rowDetail">
            {header.subtitle}
          </AppText>
        </View>
        <OfflineNotice inset={false} savedAt={items.dataUpdatedAt} />
        <BriefCard title="Times">
          {times.data === undefined ? (
            <Pending error={times.error} retry={onRefresh} />
          ) : (
            <BriefTimes times={briefTimes(times.data, groups.data ?? [])} />
          )}
        </BriefCard>
        <BriefCard
          summary={briefClockLabel(times.data ?? [], timeZone)}
          title="Order"
        >
          {items.data === undefined ? (
            <Pending error={items.error} retry={onRefresh} />
          ) : (
            <BriefOrder
              openChart={chordCharts ? openChart : null}
              order={briefOrder(items.data, times.data ?? [])}
            />
          )}
        </BriefCard>
        {groups.data === undefined ? (
          <BriefCard title="Team">
            <Pending error={plan.error ?? groups.error} retry={onRefresh} />
          </BriefCard>
        ) : (
          <BriefTeams teams={briefTeams(groups.data)} />
        )}
      </ScrollView>
    </>
  );
};
