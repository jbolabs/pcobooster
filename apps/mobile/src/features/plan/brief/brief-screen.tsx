import type { PlanNoteCategory } from "@pcobooster/contracts/http/catalog";
import {
  briefClockLabel,
  briefOrder,
  briefTeams,
  briefTimes,
} from "@pcobooster/planning-center-models/plan-brief";
import { Stack, useRouter } from "expo-router";
import { useRef, useState } from "react";
import type { RefObject } from "react";
import { RefreshControl, ScrollView, Share, View } from "react-native";
import type { HostInstance } from "react-native";

import { useFeatures } from "../../../app-shell/features";
import { whileSharing } from "../../../components/action-sheet";
import { EmptyState } from "../../../components/empty-state";
import { HeaderAnchor } from "../../../components/header-anchor";
import { OfflineNotice } from "../../../components/offline";
import { anchorRect, anchorTag } from "../../../components/share-anchor";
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
import { BriefNotes } from "./brief-notes";
import { RehearseCard } from "./rehearse-card";
import { shareBrief } from "./share-brief";
import { useBrief } from "./use-brief";
import type { ShareableBrief } from "./use-brief";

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

/** What leaders wrote on the plan itself; absent until there is some. */
const NotesCard = ({
  query: { data, error },
  retry,
}: {
  query: { data?: readonly PlanNoteCategory[]; error: Error | null };
  retry: () => void;
}) => {
  if (data !== undefined && data.length > 0) {
    return (
      <BriefCard title="Notes">
        <BriefNotes categories={data} />
      </BriefCard>
    );
  }
  return error === null ? null : (
    <BriefCard title="Notes">
      <Pending error={error} retry={retry} />
    </BriefCard>
  );
};

/** The ways to share the brief; null until there is a whole brief to share. */
const useShareBrief = (
  shareable: ShareableBrief | null,
  timeZone: string,
  scope: string,
  anchor: RefObject<HostInstance | null>
) => {
  const toasts = useToasts();
  const [sharing, setSharing] = useState(false);
  if (shareable === null || sharing) {
    return null;
  }
  const run = (open: () => Promise<void>) => () => {
    setSharing(true);
    void (async () => {
      try {
        await open();
      } catch {
        toasts.showError("Couldn’t share this brief.");
      }
      setSharing(false);
    })();
  };
  return {
    text: run(async () => {
      await whileSharing(
        async () =>
          await Share.share(
            { message: shareable.writeText() },
            { anchor: anchorTag(anchor.current) }
          )
      );
    }),
    pdf: run(async () => {
      const rect = anchorRect(anchor.current);
      if (!(await shareBrief(shareable.page, timeZone, scope, rect))) {
        toasts.showError("Sharing isn’t available on this device.");
      }
    }),
  };
};

/**
 * Everything someone who steps in late to lead needs, read-only and in one place: the times,
 * the order with its keys and cues, and the team. Share sends it as text for a
 * group chat, or as a one-page PDF.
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
    notes,
    rehearsal,
    changes,
    removed,
    seenTimes,
    shareable,
    refreshing,
    onRefresh,
  } = useBrief();
  const router = useRouter();
  const songPath = useSongPath();
  const { chordCharts } = useFeatures();
  const anchor = useRef<HostInstance>(null);
  const share = useShareBrief(shareable, timeZone, scope, anchor);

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
    unstable_headerRightItems: () => [
      {
        type: "menu" as const,
        label: "Share",
        accessibilityLabel: "Share the brief",
        icon: {
          type: "sfSymbol" as const,
          name: "square.and.arrow.up" as const,
        },
        disabled: share === null,
        menu: {
          items: [
            {
              type: "action" as const,
              label: "Share as text",
              onPress: () => {
                share?.text();
              },
            },
            {
              type: "action" as const,
              label: "Share as PDF",
              onPress: () => {
                share?.pdf();
              },
            },
          ],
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
            <BriefTimes
              seen={seenTimes}
              times={briefTimes(times.data, groups.data ?? [])}
            />
          )}
        </BriefCard>
        <NotesCard query={notes} retry={onRefresh} />
        <BriefCard
          summary={briefClockLabel(
            items.data ?? [],
            times.data ?? [],
            timeZone
          )}
          title="Order"
        >
          {items.data === undefined ? (
            <Pending error={items.error} retry={onRefresh} />
          ) : (
            <BriefOrder
              changes={changes}
              removed={removed}
              openChart={chordCharts ? openChart : null}
              order={briefOrder(items.data, times.data ?? [])}
            />
          )}
        </BriefCard>
        {/* Read after the page, so it never pushes the order down. */}
        <RehearseCard rehearsal={rehearsal} />
        {groups.data === undefined ? (
          <BriefCard title="Team">
            <Pending error={plan.error ?? groups.error} retry={onRefresh} />
          </BriefCard>
        ) : (
          <BriefTeams teams={briefTeams(groups.data)} />
        )}
      </ScrollView>
      <HeaderAnchor ref={anchor} />
    </>
  );
};
