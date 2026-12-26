import { collectUnnotifiedPeople } from "@pcobooster/planning-center-models/scheduling-notifications";
import { isWithinWeek } from "@pcobooster/planning-center-models/soon";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { useProductClient } from "../../app-shell/queries";
import { useNavigationPath } from "../../app-shell/use-navigation-path";
import { useVisibleQuery as useQuery } from "../../app-shell/visible-queries";
import { EmptyState } from "../../components/empty-state";
import { PillButton } from "../../components/pill-button";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { useAccessibilityTextSize } from "../../design/text-size";
import { useClock } from "../../lib/environment";
import { AddPositionSheet } from "../assign/add-position-sheet";
import type { RosterAccess } from "./access";
import { EarlierTeamButton, EarlierTeamSheet } from "./earlier-team";
import { FillLineupButton } from "./fill-lineup";
import { NotifyBanner, TeamSection } from "./lineup-rows";
import { ReadStatus } from "./read-status";
import { assignHref, planReads } from "./reads";
import type { PlanIds } from "./reads";
import { usePlanWriter } from "./use-plan-writer";
import { useRosterConflicts } from "./use-roster-conflicts";
import { UsualSpotsButton } from "./usual-spots";
import { useUsualGroups } from "./usual-staffing";

export const PlanLineup = ({
  ids,
  collapsed,
  onToggle,
  onSend,
  canSchedule,
  canScheduleTeam,
  notice,
  isChoosingEarlierTeam,
  onCloseEarlierTeam,
}: {
  ids: PlanIds;
  collapsed: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onSend?: () => void;
  canSchedule: boolean;
  canScheduleTeam: RosterAccess["canScheduleTeam"];
  notice: RosterAccess["notice"];
  /** Opened from the plan's More menu. */
  isChoosingEarlierTeam: boolean;
  onCloseEarlierTeam: () => void;
}) => {
  const context = useProductClient();
  const query = useQuery(planReads.groups(context, ids));
  const writer = usePlanWriter(ids);
  const router = useRouter();
  const clock = useClock();
  const navigationPath = useNavigationPath();
  const [addingTeam, setAddingTeam] = useState(false);
  /** Only a full-width button has room for a second line. */
  const isLargeText = useAccessibilityTextSize();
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
  const earlierTeamSheet =
    isChoosingEarlierTeam && date !== undefined ? (
      <EarlierTeamSheet
        plan={{ ids, date, groups }}
        onClose={onCloseEarlierTeam}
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
        {earlierTeamSheet}
      </>
    );
  }
  const counted = usual.groups ?? groups;
  const people = collectUnnotifiedPeople(groups);
  const pressing = date !== undefined && isWithinWeek(date, clock.now());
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
      {schedulesWholePlan ? (
        <FillLineupButton ids={ids} date={date} groups={groups} usual={usual} />
      ) : null}
      {people.length === 0 ? null : (
        <SurfaceCard padding="none">
          <NotifyBanner count={people.length} onSend={onSend} />
        </SurfaceCard>
      )}
      {counted.map((group) => (
        <TeamSection
          key={group.teamId}
          group={group}
          conflicts={conflicts}
          collapsed={collapsed.has(group.teamId)}
          pressing={pressing}
          onToggle={() => {
            onToggle(group.teamId);
          }}
          canSchedule={canScheduleTeam(group.teamId)}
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
      {addTeam}
      {addTeamSheet}
      {earlierTeamSheet}
    </View>
  );
};
