import type { PlanTime } from "@pcobooster/planning-center-models/types";
import { useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { usePullToRefresh } from "../../../app-shell/connection";
import { useProductClient } from "../../../app-shell/queries";
import { useVisibleQuery as useQuery } from "../../../app-shell/visible-queries";
import { CardHeader } from "../../../components/card-header";
import { EmptyState } from "../../../components/empty-state";
import { FloatingGlassBar } from "../../../components/floating-glass-bar";
import { Hairline } from "../../../components/hairline";
import { SurfaceCard } from "../../../components/surface-card";
import { AppText } from "../../../design/app-text";
import { colors } from "../../../design/colors";
import { Spacing } from "../../../design/metrics";
import { useAccessibilityTextSize } from "../../../design/text-size";
import { useClock, useOrgTimeZone } from "../../../lib/environment";
import { useOfferUndo } from "../../../lib/undo";
import { useContentAccess } from "../content-access";
import { isPlaceholderId } from "../placeholder-ids";
import { ReadStatus } from "../read-status";
import { planReads } from "../reads";
import type { PlanIds } from "../reads";
import { usePlanWriter } from "../use-plan-writer";
import { timeDays } from "./logic";
import { TimeEditor } from "./time-editor";
import { TimeRow } from "./time-row";
import { TimelineTrack } from "./timeline-track";

/** The space between day cards, as between cards on the other tabs. */
const SECTION_GAP = 16;
/** Lets the last card scroll clear of the floating "Add time" button. */
const ADD_BUTTON_CLEARANCE = 80;

const styles = StyleSheet.create({
  content: { gap: SECTION_GAP, padding: 16 },
  timeline: { paddingHorizontal: 16, paddingVertical: 8 },
});

type EditorRequest =
  | { kind: "edit"; time: PlanTime }
  | { kind: "add"; template: PlanTime[] };
export const PlanTimes = ({ ids }: { ids: PlanIds }) => {
  const context = useProductClient();
  const zone = useOrgTimeZone();
  const clock = useClock();
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  // Its labels can’t grow with the text, and the rows say the same.
  const largeText = useAccessibilityTextSize();
  const times = useQuery(planReads.times(context, ids));
  const groups = useQuery(planReads.groups(context, ids));
  const plan = useQuery(planReads.plan(context, ids));
  const access = useContentAccess(ids.serviceTypeId);
  const writer = usePlanWriter(ids);
  const offerUndo = useOfferUndo();
  const [editor, setEditor] = useState<EditorRequest | null>(null);
  const pull = usePullToRefresh(async () => {
    writer.sendHeld();
    await Promise.all([times.refetch(), groups.refetch()]);
  });
  const open = (time: PlanTime) => {
    if (!isPlaceholderId(time.id)) {
      setEditor({ kind: "edit", time });
    }
  };
  const remove = (time: PlanTime) => {
    offerUndo(
      `Deleted ${time.name || "Untitled time"}`,
      writer.deleteTimeWithUndo(time.id)
    );
  };
  if (times.data === undefined) {
    return (
      <View style={{ padding: 16 }}>
        <ReadStatus
          error={times.error}
          retry={() => {
            void times.refetch();
          }}
        />
      </View>
    );
  }
  const days = timeDays(times.data, zone, clock.now());
  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        testID="plan-times"
        contentContainerStyle={[
          styles.content,
          {
            paddingBottom:
              insets.bottom +
              (access.canAddTime
                ? ADD_BUTTON_CLEARANCE * Math.max(1, fontScale)
                : SECTION_GAP),
          },
        ]}
        refreshControl={
          <RefreshControl {...pull} tintColor={colors.inkSecondary} />
        }
      >
        {access.notice === null ? null : (
          <AppText font="meta" color={colors.inkSecondary}>
            {access.notice}
          </AppText>
        )}
        {times.data.length === 0 ? (
          <SurfaceCard padding="none">
            <EmptyState
              artwork="plan"
              title="No plan times yet"
              description="Add rehearsal, service, or other times for this plan."
            />
          </SurfaceCard>
        ) : null}
        {days.map((day) => (
          <SurfaceCard key={day.key} padding="none">
            <CardHeader title={day.label} summary={day.relative} />
            {day.times.length < 2 || largeText ? null : (
              <View style={styles.timeline}>
                <TimelineTrack times={day.times} zone={zone} onSelect={open} />
              </View>
            )}
            {day.times.map((time, index) => (
              <View key={time.id}>
                {index === 0 && (day.times.length < 2 || largeText) ? null : (
                  <Hairline inset={Spacing.lg} />
                )}
                <TimeRow
                  time={time}
                  groups={groups.data ?? []}
                  zone={zone}
                  canChange={
                    access.canChangeTime(time.timeType) &&
                    !isPlaceholderId(time.id)
                  }
                  canAdd={access.canAddTime}
                  onOpen={() => {
                    open(time);
                  }}
                  onDuplicate={() => {
                    setEditor({ kind: "add", template: [time] });
                  }}
                  onDelete={() => {
                    remove(time);
                  }}
                />
              </View>
            ))}
          </SurfaceCard>
        ))}
      </ScrollView>
      {access.canAddTime ? (
        <FloatingGlassBar
          alignment="trailing"
          actions={[
            {
              id: "time",
              title: "Add time",
              systemImage: "plus",
              isProminent: true,
              onPress: () => {
                setEditor({ kind: "add", template: times.data ?? [] });
              },
            },
          ]}
        />
      ) : null}
      {editor === null || groups.data === undefined ? null : (
        <TimeEditor
          key={editor.kind === "edit" ? editor.time.id : "create"}
          time={editor.kind === "edit" ? editor.time : undefined}
          template={editor.kind === "add" ? editor.template : []}
          groups={groups.data}
          groupsError={groups.error}
          retryGroups={() => {
            void groups.refetch();
          }}
          zone={zone}
          now={clock.now()}
          planDate={plan.data?.sortDate ?? null}
          canChange={access.canChangeTime}
          writer={writer.content}
          onDelete={remove}
          onClose={() => {
            setEditor(null);
          }}
        />
      )}
    </View>
  );
};
