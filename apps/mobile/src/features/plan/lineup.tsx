import { collectUnnotifiedPeople } from "@pcobooster/planning-center-models/scheduling-notifications";
import type { TeamPosition } from "@pcobooster/planning-center-models/types";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { useProductClient } from "../../app-shell/queries";
import { useNavigationPath } from "../../app-shell/use-navigation-path";
import { useVisibleQuery as useQuery } from "../../app-shell/visible-queries";
import { showActionSheet } from "../../components/action-sheet";
import { EmptyState } from "../../components/empty-state";
import { SurfaceColorProvider } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import type { RosterAccess } from "./access";
import { FillLineupButton } from "./fill-lineup";
import { NotifyBanner, StaffingStrip, TeamSection } from "./lineup-rows";
import { ReadStatus } from "./read-status";
import { assignHref, planReads } from "./reads";
import type { PlanIds } from "./reads";
import { canAddSlot, canRemoveSlot, focusLineup, staffing } from "./roster";
import type { LineupFocus } from "./roster";
import { usePlanWriter } from "./use-plan-writer";
import { useRosterConflicts } from "./use-roster-conflicts";

/** The open spots of one position, in a system sheet at the bottom of the screen. */
const showSlotActions = (
  position: TeamPosition,
  onAdjust: (change: "add" | "remove") => void
) => {
  const changes = [
    ...(canAddSlot(position)
      ? [{ change: "add" as const, label: "Add Open Spot" }]
      : []),
    ...(canRemoveSlot(position)
      ? [{ change: "remove" as const, label: "Remove Open Spot" }]
      : []),
  ];
  showActionSheet(
    {
      title: position.name,
      options: ["Cancel", ...changes.map(({ label }) => label)],
      cancelButtonIndex: 0,
    },
    (index) => {
      const chosen = changes[index - 1];
      if (chosen !== undefined) {
        onAdjust(chosen.change);
      }
    }
  );
};

export const PlanLineup = ({
  ids,
  collapsed,
  onToggle,
  onSend,
  canSchedule,
  notice,
}: {
  ids: PlanIds;
  collapsed: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onSend?: () => void;
  canSchedule: boolean;
  notice: RosterAccess["notice"];
}) => {
  const context = useProductClient();
  const query = useQuery(planReads.groups(context, ids));
  const writer = usePlanWriter(ids);
  const router = useRouter();
  const navigationPath = useNavigationPath();
  const [focus, setFocus] = useState<LineupFocus | null>(null);
  const groups = query.data;
  const conflicts = useRosterConflicts(ids, groups);
  if (groups === undefined) {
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
  if (groups.length === 0) {
    return (
      <EmptyState
        artwork="plan"
        title="No slots found"
        description="This plan has no team positions yet."
      />
    );
  }
  const people = collectUnnotifiedPeople(groups);
  // Filling the last open spot ends that focus.
  const activeFocus =
    focus === null || staffing(groups)[focus] === 0 ? null : focus;
  return (
    <View
      testID="plan-lineup"
      style={{ gap: 12, paddingHorizontal: 16, paddingTop: 4 }}
    >
      {notice === null ? null : (
        <View
          style={{
            padding: 16,
            gap: 4,
            backgroundColor: colors.infoSurface,
            borderRadius: 16,
          }}
        >
          <AppText font="rowTitleEmphasized">{notice.title}</AppText>
          <AppText font="rowDetail" color={colors.inkSecondary}>
            {notice.message}
          </AppText>
        </View>
      )}
      <StaffingStrip focus={activeFocus} groups={groups} onFocus={setFocus} />
      {/* Someone who schedules only the teams they lead can't fill a whole plan. */}
      {canSchedule && notice === null ? (
        <FillLineupButton ids={ids} groups={groups} />
      ) : null}
      {people.length === 0 ? null : (
        <SurfaceColorProvider value="surfaceCard">
          <View
            style={{
              backgroundColor: colors.surfaceCard,
              borderRadius: 26,
              borderCurve: "continuous",
              overflow: "hidden",
            }}
          >
            <NotifyBanner
              names={people.map((person) => person.name)}
              onSend={onSend}
            />
          </View>
        </SurfaceColorProvider>
      )}
      {focusLineup(groups, activeFocus).map((group) => (
        <TeamSection
          key={group.teamId}
          group={group}
          conflicts={conflicts}
          // What was asked for is never hidden inside a closed team.
          collapsed={activeFocus === null && collapsed.has(group.teamId)}
          onToggle={() => {
            onToggle(group.teamId);
          }}
          canSchedule={canSchedule}
          onSlots={(position) => {
            showSlotActions(position, (change) => {
              void writer.adjust(position, change);
            });
          }}
          onPerson={(person, position) => {
            router.push({
              pathname: "/lineup-person",
              params: {
                ...ids,
                teamId: position.teamId,
                positionId: position.id,
                personId: person.personId ?? person.id,
              },
            });
          }}
          onOpen={(position) => {
            router.push(
              navigationPath(assignHref(ids, position.teamId, position.id))
            );
          }}
        />
      ))}
    </View>
  );
};
