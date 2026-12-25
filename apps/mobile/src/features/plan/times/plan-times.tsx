import {
  HStack,
  Host,
  List,
  RNHostView,
  Section,
  Spacer,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityElement,
  background,
  frame,
  listRowBackground,
  listRowSeparator,
  listRowSeparatorTint,
  listSectionMargins,
  listSectionSpacing,
  listStyle,
  refreshable,
  scrollContentBackground,
} from "@expo/ui/swift-ui/modifiers";
import type { PlanTime } from "@pcobooster/planning-center-models/types";
import { useState } from "react";
import { ScrollView, View } from "react-native";

import { refreshWhileOnline } from "../../../app-shell/connection";
import { useProductClient } from "../../../app-shell/queries";
import { useVisibleQuery as useQuery } from "../../../app-shell/visible-queries";
import { CARD_HEADER_TINT } from "../../../components/card-header";
import { EmptyState } from "../../../components/empty-state";
import { FloatingGlassBar } from "../../../components/floating-glass-bar";
import { SurfaceCard } from "../../../components/surface-card";
import { AppText } from "../../../design/app-text";
import {
  colors,
  resolvedTokenColor,
  tintedTokenColor,
  useColorVariant,
} from "../../../design/colors";
import { useClock, useOrgTimeZone } from "../../../lib/environment";
import { useOfferUndo } from "../../../lib/undo";
import { useContentAccess } from "../content-access";
import { NativeLabel } from "../native-label";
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
const ADD_BUTTON_CLEARANCE = 44;

type EditorRequest =
  | { kind: "edit"; time: PlanTime }
  | { kind: "add"; template: PlanTime[] };
export const PlanTimes = ({ ids }: { ids: PlanIds }) => {
  const context = useProductClient();
  const zone = useOrgTimeZone();
  const clock = useClock();
  const variant = useColorVariant();
  const times = useQuery(planReads.times(context, ids));
  const groups = useQuery(planReads.groups(context, ids));
  const plan = useQuery(planReads.plan(context, ids));
  const access = useContentAccess(ids.serviceTypeId);
  const writer = usePlanWriter(ids);
  const offerUndo = useOfferUndo();
  const [editor, setEditor] = useState<EditorRequest | null>(null);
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
      <Host style={{ flex: 1 }}>
        <List
          modifiers={[
            listStyle("insetGrouped"),
            listSectionSpacing(SECTION_GAP),
            scrollContentBackground("hidden"),
            background(resolvedTokenColor("surfaceCanvas", variant)),
            refreshable(async () => {
              writer.sendHeld();
              await refreshWhileOnline(
                async () =>
                  await Promise.all([times.refetch(), groups.refetch()])
              );
            }),
          ]}
        >
          {access.notice === null ? null : (
            <NativeLabel font="meta">{access.notice}</NativeLabel>
          )}
          {days.map((day, index) => (
            <Section
              key={day.key}
              modifiers={
                index === 0
                  ? [listSectionMargins({ edges: "top", length: 16 })]
                  : []
              }
            >
              <HStack
                modifiers={[
                  listRowBackground(
                    tintedTokenColor(
                      "surfaceMuted",
                      "surfaceCard",
                      variant,
                      CARD_HEADER_TINT
                    )
                  ),
                  listRowSeparator("hidden"),
                  accessibilityElement("combine"),
                  accessibilityAddTraits(["isHeader"]),
                ]}
              >
                <NativeLabel font="subheadline" weight="semibold">
                  {day.label}
                </NativeLabel>
                <Spacer />
                <NativeLabel font="subheadline" color="inkSecondary">
                  {day.relative}
                </NativeLabel>
              </HStack>
              {day.times.length < 2 ? null : (
                <VStack
                  modifiers={[
                    listRowBackground(
                      resolvedTokenColor("surfaceCard", variant)
                    ),
                    listRowSeparatorTint(
                      resolvedTokenColor("hairlineSubtle", variant)
                    ),
                  ]}
                >
                  <RNHostView matchContents>
                    <TimelineTrack
                      times={day.times}
                      zone={zone}
                      onSelect={open}
                    />
                  </RNHostView>
                </VStack>
              )}
              {day.times.map((time) => (
                <TimeRow
                  key={time.id}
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
              ))}
            </Section>
          ))}
          {access.canAddTime ? (
            // Lets the last card scroll clear of the floating "Add time" button.
            <Section>
              <Spacer
                modifiers={[
                  frame({ height: ADD_BUTTON_CLEARANCE }),
                  listRowBackground("#00000000"),
                  listRowSeparator("hidden"),
                ]}
              />
            </Section>
          ) : null}
        </List>
      </Host>
      {times.data.length === 0 ? (
        <ScrollView
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: colors.surfaceCanvas,
          }}
          contentContainerStyle={{ padding: 16, gap: 16 }}
        >
          {access.notice === null ? null : (
            <AppText font="meta" color={colors.inkSecondary}>
              {access.notice}
            </AppText>
          )}
          <SurfaceCard padding="none">
            <EmptyState
              artwork="plan"
              title="No plan times yet"
              description="Add rehearsal, service, or other times for this plan."
            />
          </SurfaceCard>
        </ScrollView>
      ) : null}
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
