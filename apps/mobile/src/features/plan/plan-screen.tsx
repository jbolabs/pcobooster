import { Host, Picker, Text as SwiftText } from "@expo/ui/swift-ui";
import { controlSize, pickerStyle, tag } from "@expo/ui/swift-ui/modifiers";
import { useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import type { ReactNode } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";

import { isPad } from "../../app-shell/is-pad";
import { useProductClient } from "../../app-shell/queries";
import { useTwoPanes } from "../../app-shell/two-pane";
import { EmptyState } from "../../components/empty-state";
import { OfflineNotice } from "../../components/offline";
import { PillButton } from "../../components/pill-button";
import { colors } from "../../design/colors";
import { Metrics } from "../../design/metrics";
import { useClock } from "../../lib/environment";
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
  /** Behind the open tab at its size, so it keeps its scroll position. */
  paneBehind: { inset: 0, opacity: 0, position: "absolute" },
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

/** A tab once opened, which stays where it was left while another is open. */
const KeptPane = ({
  shown,
  beside = false,
  children,
}: {
  shown: boolean;
  /** Whether the order shows to its left. */
  beside?: boolean;
  children: ReactNode;
}) => (
  <View
    accessibilityElementsHidden={!shown}
    pointerEvents={shown ? "auto" : "none"}
    style={[
      shown ? styles.pane : styles.paneBehind,
      beside ? styles.tabBeside : null,
    ]}
  >
    {children}
  </View>
);

/** Bringing back an earlier team, offered while the plan is ahead and all of it can be scheduled. */
const useEarlierTeamChoice = ({
  canSchedule,
  notice,
  plan,
}: ReturnType<typeof usePlanShell>) => {
  const [isOpen, setIsOpen] = useState(false);
  const now = useClock().now();
  const date = plan.data?.sortDate;
  const isOffered =
    canSchedule && notice === null && date !== undefined && date > now;
  return {
    isOpen,
    open: isOffered
      ? () => {
          setIsOpen(true);
        }
      : undefined,
    handleClose: () => {
      setIsOpen(false);
    },
  };
};

const PlanContent = () => {
  const shell = usePlanShell();
  const { canEdit } = useContentAccess(shell.ids.serviceTypeId);
  const [editingTitles, setEditingTitles] = useState(false);
  const earlierTeam = useEarlierTeamChoice(shell);
  const beside = useTwoPanes();
  const panes = planPanes(shell.segment, beside);
  const router = useRouter();
  const [opened, setOpened] = useState<ReadonlySet<PlanSegment>>(new Set());
  const open: PlanSegment[] = [
    ...(panes.order ? ["Plan" as const] : []),
    ...(panes.tab === null ? [] : [panes.tab]),
  ];
  const unopened = open.filter((name) => !opened.has(name));
  if (unopened.length > 0) {
    setOpened(new Set([...opened, ...unopened]));
  }
  const openedTabs = panes.choices.filter(
    (name) => name !== "Plan" && opened.has(name)
  );
  const openTab: PlanSegment = panes.tab ?? "Plan";
  const hasPlan = shell.plan.data !== undefined && shell.plan.data !== null;
  const toolbar = {
    header: shell.header,
    segment: openTab,
    onTitleMenu: shell.handleTitleMenu,
    onCollapse: shell.handleCollapse,
    onExpand: shell.handleExpand,
    onEarlierTeam: earlierTeam.open,
    onEditTitles:
      hasPlan && canEdit
        ? () => {
            setEditingTitles(true);
          }
        : undefined,
    onOpenBrief: hasPlan ? shell.handleBrief : undefined,
    onOpenPlanningCenter: shell.handleSend,
  };
  const tabContent = (tab: PlanSegment) => {
    if (tab === "Files") {
      return <PlanFiles ids={shell.ids} />;
    }
    if (tab === "Times") {
      return <PlanTimes ids={shell.ids} />;
    }
    return (
      <ScrollView
        style={{ backgroundColor: colors.surfaceCanvas }}
        // The end of the list, where Add team is, rests above the tab bar.
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={shell.refreshing}
            onRefresh={shell.handleRefresh}
            tintColor={colors.inkSecondary}
          />
        }
      >
        <PlanLineup
          ids={shell.ids}
          collapsed={shell.collapsed}
          onToggle={shell.handleToggle}
          onSend={shell.handleSend}
          canSchedule={shell.canSchedule}
          canScheduleTeam={shell.canScheduleTeam}
          notice={shell.notice}
          isChoosingEarlierTeam={earlierTeam.isOpen}
          onCloseEarlierTeam={earlierTeam.handleClose}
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
            shell.handleSegment(value);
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
        {opened.has("Plan") ? (
          <KeptPane key="order" shown={panes.order}>
            {beside ? title : null}
            {beside ? (
              <PlanOfflineNotice ids={shell.ids} segment="Plan" />
            ) : null}
            <PlanRunSheet
              ids={shell.ids}
              toolbar={panes.order ? toolbar : null}
            />
          </KeptPane>
        ) : null}
        {openedTabs.length === 0 ? null : (
          <KeptPane key="tabs" beside={beside} shown={panes.tab !== null}>
            {beside ? picker : null}
            {beside ? (
              <PlanOfflineNotice ids={shell.ids} segment={openTab} />
            ) : null}
            <View style={styles.pane}>
              {openedTabs.map((name) => (
                <KeptPane key={name} shown={panes.tab === name}>
                  {tabContent(name)}
                </KeptPane>
              ))}
            </View>
          </KeptPane>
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
