import { Host, Picker, Text as SwiftText } from "@expo/ui/swift-ui";
import { disabled, pickerStyle, tag } from "@expo/ui/swift-ui/modifiers";
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { describeRosterConflict } from "@pcobooster/planning-center-models/roster-conflicts";
import type { RosterConflict } from "@pcobooster/planning-center-models/roster-conflicts";
import { describeSchedulingNotification } from "@pcobooster/planning-center-models/scheduling-notifications";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";

import { sharedReads, useProductClient } from "../../app-shell/queries";
import { useVisibleQuery as useQuery } from "../../app-shell/visible-queries";
import { BottomActionBar } from "../../components/bottom-action-bar";
import { EmptyState } from "../../components/empty-state";
import { GlassButtonStack } from "../../components/glass-button";
import type { GlassAction } from "../../components/glass-button";
import { PersonAvatar } from "../../components/person-avatar";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { playHaptic } from "../../design/haptics";
import { Spacing } from "../../design/metrics";
import { scheduleStatusLabel, scheduleStatuses } from "../../design/status";
import { useAccessibilityTextSize } from "../../design/text-size";
import { useClock, useOrgTimeZone } from "../../lib/environment";
import { useOfferUndo } from "../../lib/undo";
import { rosterAccess } from "./access";
import { rosterAssignment } from "./assignment";
import type { RosterAssignment } from "./assignment";
import { ChangeDateRow, DateChoices } from "./date-choices";
import { PersonDraft } from "./person-draft";
import { ReadStatus } from "./read-status";
import { planReads } from "./reads";
import type { PlanIds } from "./reads";
import { ReplacementChoices } from "./replace-person";
import { replaceableSpot } from "./replaceable-spot";
import type { FilledSpot } from "./replaceable-spot";
import { personStatus } from "./roster";
import type { PersonStatus } from "./roster";
import { useOpenPlanningCenterPerson } from "./roster-links";
import { usePlanWriter, usePlanWriters } from "./use-plan-writer";
import { useRosterConflicts } from "./use-roster-conflicts";

const PersonEditor = ({
  ids,
  assignment,
  caption,
  conflict,
  canSchedule,
  spot,
}: {
  ids: PlanIds;
  assignment: RosterAssignment;
  caption: string;
  conflict: RosterConflict | undefined;
  canSchedule: boolean;
  /** Undefined when nobody else can be put here, such as on a past plan. */
  spot: FilledSpot | undefined;
}) => {
  const { person } = assignment;
  const draft = useRef<PersonDraft | null>(null);
  const initialPerson = useRef(assignment);

  const [status, setStatus] = useState(() => personStatus(person));
  const [view, setView] = useState<"person" | "replace" | "date">("person");
  // Pinned buttons would cover the window at the largest sizes, so there they scroll with it.
  const isStacked = useAccessibilityTextSize();
  const writer = usePlanWriter(ids);
  const writerFor = usePlanWriters();
  const offerUndo = useOfferUndo();
  const router = useRouter();
  const zone = useOrgTimeZone();
  const openPlanningCenterPerson = useOpenPlanningCenterPerson();
  const { personId } = person;
  const notification = describeSchedulingNotification(
    person.notification,
    zone
  );
  useEffect(() => {
    const editor = new PersonDraft(initialPerson.current);
    draft.current = editor;
    return () => {
      void editor.commit(writer);
    };
  }, [writer]);
  const remove = () => {
    draft.current?.discard();
    router.back();
    offerUndo(`Unscheduled ${person.name}`, writer.removeWithUndo(assignment));
  };
  if (view !== "person" && spot !== undefined) {
    return (
      <>
        <Stack.Screen
          options={{
            title: view === "date" ? "Change date" : `Replace ${person.name}`,
            unstable_headerLeftItems: () => [
              {
                type: "button",
                label: "Back",
                icon: { type: "sfSymbol", name: "chevron.backward" },
                onPress: () => {
                  setView(view === "date" ? "replace" : "person");
                },
              },
            ],
            unstable_headerRightItems: () => [],
          }}
        />
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{ gap: 16, padding: 16, paddingBottom: 32 }}
        >
          {view === "date" ? (
            <DateChoices
              ids={ids}
              spot={spot}
              personId={assignment.identity.personId}
              onChoose={({ planId, seriesId, date, change }) => {
                draft.current?.discard();
                router.back();
                offerUndo(
                  change.person === null
                    ? `Moved ${person.name} to ${formatCalendarDateLabel(date, zone, "monthDay")}`
                    : `${person.name} and ${change.person.name} traded dates`,
                  writer.changeDateWithUndo(
                    assignment,
                    spot,
                    writerFor({
                      serviceTypeId: ids.serviceTypeId,
                      planId,
                      seriesId,
                    }),
                    change
                  )
                );
              }}
            />
          ) : (
            <>
              <ChangeDateRow
                onPress={() => {
                  setView("date");
                }}
              />
              <ReplacementChoices
                ids={ids}
                spot={spot}
                onChoose={(replacement) => {
                  draft.current?.discard();
                  router.back();
                  offerUndo(
                    `Replaced ${person.name} with ${replacement.fullName}`,
                    writer.replaceWithUndo(
                      assignment,
                      replacement,
                      spot.position,
                      spot.teamName
                    )
                  );
                }}
              />
            </>
          )}
        </ScrollView>
      </>
    );
  }
  const actions: GlassAction[] = [
    ...(spot === undefined
      ? []
      : [
          {
            title: "Replace",
            role: "secondary" as const,
            systemImage: "arrow.left.arrow.right" as const,
            onPress: () => {
              setView("replace");
            },
          },
        ]),
    {
      title: "Unschedule",
      role: "destructive",
      systemImage: "trash",
      onPress: remove,
    },
  ];
  return (
    <View
      collapsable={false}
      style={{ flex: 1, backgroundColor: colors.surfaceCanvas }}
    >
      <Stack.Screen
        options={{
          title: "",
          unstable_headerLeftItems: () => [],
          unstable_headerRightItems: () => [
            ...(personId === null || personId === undefined
              ? []
              : [
                  {
                    type: "button" as const,
                    label: "Open in Planning Center",
                    accessibilityLabel: `Open ${person.name} in Planning Center`,
                    icon: {
                      type: "sfSymbol" as const,
                      name: "arrow.up.right.square" as const,
                    },
                    onPress: () => {
                      openPlanningCenterPerson(personId);
                    },
                  },
                ]),
            {
              type: "button",
              label: "Close",
              icon: { type: "sfSymbol", name: "xmark" },
              onPress: () => {
                router.back();
              },
            },
          ],
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: 16, gap: 16 }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 16,
            paddingVertical: 8,
          }}
        >
          <PersonAvatar
            name={person.name}
            photoUrl={person.photoThumbnailUrl}
            size="hero"
            status={status}
          />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText font="pageTitle">{person.name}</AppText>
            <AppText font="rowDetail" color={colors.inkSecondary}>
              {caption}
            </AppText>
            {conflict === undefined
              ? null
              : describeRosterConflict(conflict, zone).map((reason) => (
                  <AppText
                    key={reason}
                    font="rowDetail"
                    color={colors.statusPendingText}
                  >
                    {reason}
                  </AppText>
                ))}
          </View>
        </View>
        <AppText
          color={colors.inkSecondary}
          font="sectionLabel"
          style={{ paddingHorizontal: Spacing.lg }}
        >
          Status
        </AppText>
        <SurfaceCard contentStyle={{ gap: 12 }}>
          <Host matchContents={{ vertical: true }} style={{ width: "100%" }}>
            <Picker
              selection={status}
              onSelectionChange={(next: PersonStatus) => {
                if (draft.current !== null) {
                  draft.current.status = next;
                }
                setStatus(next);
                playHaptic(next === "declined" ? "warning" : "selection");
              }}
              modifiers={[pickerStyle("segmented"), disabled(!canSchedule)]}
            >
              {scheduleStatuses.map((value) => (
                <SwiftText key={value} modifiers={[tag(value)]}>
                  {scheduleStatusLabel[value]}
                </SwiftText>
              ))}
            </Picker>
          </Host>
          {notification === null ? null : (
            <AppText font="meta" color={colors.inkSecondary}>
              {notification}
            </AppText>
          )}
        </SurfaceCard>
        {canSchedule && isStacked ? (
          <GlassButtonStack actions={actions} />
        ) : null}
      </ScrollView>
      {canSchedule && !isStacked ? <BottomActionBar actions={actions} /> : null}
    </View>
  );
};

export const LineupPersonSheet = () => {
  const { serviceTypeId, planId, teamId, positionId, personId } =
    useLocalSearchParams<{
      serviceTypeId: string;
      planId: string;
      teamId: string;
      positionId: string;
      personId: string;
    }>();
  const context = useProductClient();
  const clock = useClock();
  const plan = useQuery(planReads.plan(context, { serviceTypeId, planId }));
  const ids = {
    serviceTypeId,
    planId,
    seriesId: plan.data?.seriesId ?? undefined,
  };
  const query = useQuery({
    ...planReads.groups(context, ids),
    enabled: plan.data !== undefined,
  });
  const conflicts = useRosterConflicts(ids, query.data);
  const access = useQuery(planReads.access(context));
  const accounts = useQuery(sharedReads.accounts(context));
  const { canScheduleTeam } = rosterAccess(
    access.data,
    serviceTypeId,
    accounts.data?.demo ?? false
  );
  const group = query.data?.find((candidate) => candidate.teamId === teamId);
  const position = group?.positions.find(
    (candidate) => candidate.id === positionId
  );
  const spot = replaceableSpot(
    group,
    position,
    plan.data?.sortDate,
    clock.now()
  );
  const person = position?.filledPeople?.find(
    (candidate) => (candidate.personId ?? candidate.id) === personId
  );
  if (person === undefined && query.data !== undefined) {
    return (
      <EmptyState
        artwork="plan"
        title="Assignment unavailable"
        description="This person is no longer in the lineup."
      />
    );
  }
  if (person === undefined) {
    return (
      <View style={{ padding: 16 }}>
        <ReadStatus
          error={query.error}
          retry={() => {
            void query.refetch();
          }}
        />
      </View>
    );
  }
  return (
    <PersonEditor
      key={`${planId}:${teamId}:${positionId}:${personId}`}
      ids={ids}
      assignment={rosterAssignment(ids, { teamId, id: positionId }, person)}
      canSchedule={canScheduleTeam(teamId)}
      spot={spot}
      conflict={conflicts.get(personId)}
      caption={`${group?.teamName ?? ""} · ${position?.name ?? ""}`}
    />
  );
};
