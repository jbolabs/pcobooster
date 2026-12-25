import { Host, Picker, Text as SwiftText } from "@expo/ui/swift-ui";
import { controlSize, pickerStyle, tag } from "@expo/ui/swift-ui/modifiers";
import { useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import type { ScrollViewInstance } from "react-native";

import { isPad } from "../../app-shell/is-pad";
import { useProductClient } from "../../app-shell/queries";
import { useTwoPanes } from "../../app-shell/two-pane";
import { EmptyState } from "../../components/empty-state";
import { OfflineNotice } from "../../components/offline";
import { PillButton } from "../../components/pill-button";
import { colors } from "../../design/colors";
import { Metrics } from "../../design/metrics";
import { useContentAccess } from "./content-access";
import { PlanFiles } from "./files/plan-files";
import { PlanLineup } from "./lineup";
import { planPanes } from "./panes";
import { PlanTitlesSheet } from "./plan-titles-sheet";
import { PlanTitle, PlanToolbar } from "./plan-toolbar";
import { ReadStatus } from "./read-status";
import { planReads, segmentLabels } from "./reads";
import type { PlanIds, PlanSegment } from "./reads";
import { PlanRunSheet } from "./runsheet/run-sheet";
import { PlanTimes } from "./times/plan-times";
import { usePlanShell } from "./use-plan-shell";

const styles = StyleSheet.create({
  // Order and the tab beside it share the width evenly.
  pane: { flex: 1 },
  panes: { flex: 1, flexDirection: "row" },
  title: {
    alignItems: "flex-start",
    paddingBottom: 8,
    paddingHorizontal: 16,
  },
  picker: { paddingBottom: 8, paddingHorizontal: 16 },
  tabBeside: {
    borderLeftColor: colors.hairlineSubtle,
    borderLeftWidth: Metrics.hairline,
  },
});

/** Offline, when the open tab's part of the plan was last read. */
const PlanOfflineNotice = ({
  ids,
  segment,
}: {
  ids: PlanIds;
  segment: PlanSegment;
}) => {
  const context = useProductClient();
  const cache = useQueryClient();
  const keys = {
    Plan: planReads.items(context, ids).queryKey,
    Lineup: planReads.groups(context, ids).queryKey,
    Times: planReads.times(context, ids).queryKey,
    Files: null,
  } satisfies Record<PlanSegment, readonly unknown[] | null>;
  const key = keys[segment];
  return (
    <OfflineNotice
      savedAt={
        key === null ? undefined : cache.getQueryState(key)?.dataUpdatedAt
      }
    />
  );
};

const PlanContent = () => {
  const shell = usePlanShell();
  const { canEdit } = useContentAccess(shell.ids.serviceTypeId);
  const [editingTitles, setEditingTitles] = useState(false);
  const beside = useTwoPanes();
  const panes = planPanes(shell.segment, beside);
  const router = useRouter();
  const scroll = useRef<ScrollViewInstance>(null);
  const offsets = useRef<Partial<Record<PlanSegment, number>>>({});
  const onSegment = (next: PlanSegment) => {
    shell.handleSegment(next);
    scroll.current?.scrollTo({
      y: offsets.current[next] ?? 0,
      animated: false,
    });
  };
  const openTab: PlanSegment = panes.tab ?? "Plan";
  const hasPlan = shell.plan.data !== undefined && shell.plan.data !== null;
  const toolbar = {
    header: shell.header,
    segment: openTab,
    onTitleMenu: shell.handleTitleMenu,
    onCollapse: shell.handleCollapse,
    onExpand: shell.handleExpand,
    onEditTitles:
      hasPlan && canEdit
        ? () => {
            setEditingTitles(true);
          }
        : undefined,
    onOpenBrief: hasPlan ? shell.handleBrief : undefined,
    onOpenPlanningCenter: shell.handleSend,
  };
  const tabContent = () => {
    if (panes.tab === "Files") {
      return <PlanFiles ids={shell.ids} />;
    }
    if (panes.tab === "Times") {
      return <PlanTimes ids={shell.ids} />;
    }
    return (
      <ScrollView
        ref={scroll}
        style={{ backgroundColor: colors.surfaceCanvas }}
        // The end of the list, where Add team is, rests above the tab bar.
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 32 }}
        onScroll={(event) => {
          offsets.current.Lineup = event.nativeEvent.contentOffset.y;
        }}
        refreshControl={
          <RefreshControl
            refreshing={shell.refreshing}
            onRefresh={shell.handleRefresh}
            tintColor={colors.inkSecondary}
          />
        }
        scrollEventThrottle={100}
      >
        <PlanLineup
          ids={shell.ids}
          collapsed={shell.collapsed}
          onToggle={shell.handleToggle}
          onSend={shell.handleSend}
          canSchedule={shell.canSchedule}
          canScheduleTeam={shell.canScheduleTeam}
          notice={shell.notice}
        />
      </ScrollView>
    );
  };
  const title = isPad ? (
    <View style={styles.title}>
      <PlanTitle {...shell.header} onMenu={shell.handleTitleMenu} />
    </View>
  ) : null;
  const picker = (
    <View style={styles.picker}>
      <Host matchContents={{ vertical: true }} style={{ width: "100%" }}>
        <Picker
          selection={openTab}
          onSelectionChange={(value: PlanSegment) => {
            onSegment(value);
          }}
          modifiers={[pickerStyle("segmented"), controlSize("large")]}
        >
          {panes.choices.map((name) => (
            <SwiftText key={name} modifiers={[tag(name)]}>
              {segmentLabels[name]}
            </SwiftText>
          ))}
        </Picker>
      </Host>
    </View>
  );
  const content = () => {
    if (shell.plan.data === undefined) {
      return (
        <View style={{ padding: 16 }}>
          <ReadStatus
            error={shell.plan.error}
            retry={() => {
              void shell.plan.refetch();
            }}
          />
        </View>
      );
    }
    if (shell.plan.data === null) {
      return (
        <EmptyState
          artwork="plan"
          title="Plan unavailable"
          description="This plan could not be loaded. Choose a plan from Services."
          actions={
            <PillButton
              title="Go to Services"
              onPress={() => {
                router.dismissTo("/services");
              }}
            />
          }
        />
      );
    }
    // The order is the same element in one pane and two, so turning the iPad keeps its place
    // and whatever is open on it.
    return (
      <View style={styles.panes}>
        {panes.order ? (
          <View key="order" style={styles.pane}>
            {beside ? title : null}
            {beside ? (
              <PlanOfflineNotice ids={shell.ids} segment="Plan" />
            ) : null}
            <PlanRunSheet ids={shell.ids} toolbar={toolbar} />
          </View>
        ) : null}
        {panes.tab === null ? null : (
          <View
            key="tab"
            style={[styles.pane, beside ? styles.tabBeside : null]}
          >
            {beside ? picker : null}
            {beside ? (
              <PlanOfflineNotice ids={shell.ids} segment={panes.tab} />
            ) : null}
            {tabContent()}
          </View>
        )}
      </View>
    );
  };
  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceCanvas }}>
      {panes.order && hasPlan ? null : <PlanToolbar {...toolbar} />}
      {beside && hasPlan ? null : title}
      {/* In two panes the picker sits over the pane it switches. */}
      {beside ? null : picker}
      {shell.plan.data === undefined || beside ? null : (
        <PlanOfflineNotice ids={shell.ids} segment={shell.segment} />
      )}
      {content()}
      {editingTitles && shell.plan.data ? (
        <PlanTitlesSheet
          ids={shell.ids}
          plan={shell.plan.data}
          onClose={() => {
            setEditingTitles(false);
          }}
        />
      ) : null}
    </View>
  );
};

export const PlanScreen = () => {
  const params = useLocalSearchParams<{
    "service-type-id": string;
    "plan-id": string;
    segment?: string;
  }>();
  return (
    <PlanContent
      key={`${params["service-type-id"]}/${params["plan-id"]}/${params.segment ?? "plan"}`}
    />
  );
};
