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
import { PillButton } from "../../components/pill-button";
import { SurfaceColorProvider } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { useAccessibilityTextSize } from "../../design/text-size";
import { AddPositionSheet } from "../assign/add-position-sheet";
import type { RosterAccess } from "./access";
import { EarlierTeamButton } from "./earlier-team";
import { FillLineupButton } from "./fill-lineup";
import { NotifyBanner, StaffingStrip, TeamSection } from "./lineup-rows";
import { ReadStatus } from "./read-status";
import { assignHref, planReads } from "./reads";
import type { PlanIds } from "./reads";
import { canAddSlot, canRemoveSlot, focusLineup, staffing } from "./roster";
import type { LineupFocus } from "./roster";
import { usePlanWriter } from "./use-plan-writer";
import { useRosterConflicts } from "./use-roster-conflicts";
import { UsualSpotsButton } from "./usual-spots";
import { useUsualGroups } from "./usual-staffing";

/** The open spots of one position, in a system sheet at the bottom of the screen. */
const showSlotActions = (
  position: TeamPosition,
  onAdjust: (change: "add" | "remove") => void
) => {
  const changes = [
    ...(canAddSlot(position)
      ? [{ change: "add" as const, label: "Add open spot" }]
      : []),
    ...(canRemoveSlot(position)
      ? [{ change: "remove" as const, label: "Remove open spot" }]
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
  canScheduleTeam,
  notice,
}: {
  ids: PlanIds;
  collapsed: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onSend?: () => void;
  canSchedule: boolean;
  canScheduleTeam: RosterAccess["canScheduleTeam"];
  notice: RosterAccess["notice"];
}) => {
  const context = useProductClient();
  const query = useQuery(planReads.groups(context, ids));
  const writer = usePlanWriter(ids);
  const router = useRouter();
  const navigationPath = useNavigationPath();
  const [addingTeam, setAddingTeam] = useState(false);
  /** Only a full-width button has room for a second line. */
  const isLargeText = useAccessibilityTextSize();
  const [focus, setFocus] = useState<LineupFocus | null>(null);
  const groups = query.data;
  const conflicts = useRosterConflicts(ids, groups);
  const plan = useQuery(planReads.plan(context, ids));
  const date = plan.data?.sortDate;
  const usual = useUsualGroups(ids.serviceTypeId, date, groups);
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
  const openPosition = (teamId: string, positionId: string) => {
    router.push(navigationPath(assignHref(ids, teamId, positionId)));
  };
  /** Someone who schedules only the teams they lead can't fill a whole plan. */
  const schedulesWholePlan = canSchedule && notice === null;
  const addTeam = canSchedule ? (
    <PillButton
      kind="secondary"
      onPress={() => {
        setAddingTeam(true);
      }}
      symbol="add"
      testID="lineup-add-team"
      title="Add team"
      wide={groups.length > 0 || isLargeText}
    />
  ) : undefined;
  const addTeamSheet = addingTeam ? (
    <AddPositionSheet
      groups={groups}
      onAdd={(added) => {
        const position = writer.addPosition(added);
        setAddingTeam(false);
        openPosition(added.teamId, position.id);
      }}
      onClose={() => {
        setAddingTeam(false);
      }}
      serviceTypeId={ids.serviceTypeId}
    />
  ) : null;
  if (groups.length === 0) {
    return (
      <>
        <EmptyState
          artwork="plan"
          title="No positions yet"
          actions={
            addTeam === undefined ? undefined : (
              <>
                {schedulesWholePlan ? (
                  <>
                    <UsualSpotsButton
                      ids={ids}
                      date={date}
                      wide={isLargeText}
                    />
                    <EarlierTeamButton
                      ids={ids}
                      date={date}
                      groups={groups}
                      wide={isLargeText}
                    />
                  </>
                ) : null}
                {addTeam}
              </>
            )
          }
        />
        {addTeamSheet}
      </>
    );
  }
  const counted = usual.groups ?? groups;
  const people = collectUnnotifiedPeople(groups);
  // Filling the last open spot ends that focus.
  const activeFocus =
    focus === null || staffing(counted)[focus] === 0 ? null : focus;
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
      <StaffingStrip focus={activeFocus} groups={counted} onFocus={setFocus} />
      {schedulesWholePlan ? (
        <>
          <FillLineupButton
            ids={ids}
            date={date}
            groups={groups}
            usual={usual}
          />
          <EarlierTeamButton ids={ids} date={date} groups={groups} />
        </>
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
      {focusLineup(counted, activeFocus).map((group) => (
        <TeamSection
          key={group.teamId}
          group={group}
          conflicts={conflicts}
          // What was asked for is never hidden inside a closed team.
          collapsed={activeFocus === null && collapsed.has(group.teamId)}
          focused={activeFocus !== null}
          onToggle={() => {
            onToggle(group.teamId);
          }}
          canSchedule={canScheduleTeam(group.teamId)}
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
            openPosition(position.teamId, position.id);
          }}
        />
      ))}
      {/* Narrowed to open or pending spots, the list isn't where teams are added. */}
      {activeFocus === null ? addTeam : null}
      {addTeamSheet}
    </View>
  );
};
