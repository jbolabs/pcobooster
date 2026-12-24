import {
  computeTeamCoverage,
  describePositionDepth,
  describePositionPerson,
  describeTeamCoverage,
} from "@pcobooster/planning-center-models/team-coverage";
import type {
  PositionCoverage as PositionCoverageOf,
  PositionPerson as PositionPersonOf,
} from "@pcobooster/planning-center-models/team-coverage";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { failureMessage, useProductClient } from "../../app-shell/queries";
import { useVisibleQuery } from "../../app-shell/visible-queries";
import { EmptyState } from "../../components/empty-state";
import { Glyph } from "../../components/glyph";
import { Hairline } from "../../components/hairline";
import { InfoBanner } from "../../components/info-banner";
import { PersonAvatar } from "../../components/person-avatar";
import { PillButton } from "../../components/pill-button";
import { SectionHeader } from "../../components/section-header";
import { SkeletonRow } from "../../components/skeleton";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Metrics, Spacing } from "../../design/metrics";
import { toneColors } from "../../design/status";
import { normalizeQuery, peopleCount, teamLabel, teamScope } from "./dashboard";
import type { PeopleDashboard, PeopleRow } from "./dashboard";
import { peopleReads } from "./reads";
import { peopleDestinations, peopleTestIds } from "./routes";
import type { RosterPerson, RosterTeam } from "./types";
import type { PeopleDashboardModel } from "./use-people-dashboard";

type PositionCoverage = PositionCoverageOf<RosterPerson>;
type PositionPerson = PositionPersonOf<RosterPerson>;

const styles = StyleSheet.create({
  banner: { padding: Spacing.lg },
  card: { marginHorizontal: Spacing.lg },
  header: { gap: Spacing.xxs, paddingHorizontal: Spacing.lg },
  people: { paddingBottom: Spacing.sm },
  person: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.md,
    minHeight: Metrics.minimumTapTarget,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xs,
  },
  position: {
    gap: Spacing.xs,
    justifyContent: "center",
    minHeight: Metrics.minimumTapTarget,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + 2,
  },
  section: { gap: Spacing.sm },
  text: { flex: 1, gap: Spacing.xxs },
  title: { alignItems: "center", flexDirection: "row", gap: Spacing.sm },
  titleText: { flex: 1 },
});

const pressedStyle = { backgroundColor: colors.surfaceHighlight };

const PersonRow = ({
  entry,
  loading,
}: {
  entry: PositionPerson;
  loading: boolean;
}) => {
  const router = useRouter();
  const { person, active } = entry;
  const served = loading ? "Loading schedule…" : describePositionPerson(entry);
  return (
    <Pressable
      accessibilityHint="Shows their serving, month, and blockouts"
      accessibilityLabel={`${person.name}, ${served}`}
      accessibilityRole="button"
      onPress={() => {
        router.push(peopleDestinations.person(person.id));
      }}
      style={({ pressed }) => [styles.person, pressed ? pressedStyle : null]}
    >
      <PersonAvatar name={person.name} photoUrl={person.photoThumbnailUrl} />
      <View style={styles.text}>
        <AppText
          color={active ? colors.ink : colors.inkSecondary}
          font="rowDetail"
          numberOfLines={1}
        >
          {person.name}
        </AppText>
        <AppText color={colors.inkSecondary} font="meta" tabular>
          {served}
        </AppText>
      </View>
    </Pressable>
  );
};

/** A position and how many people it can count on; tapping lists them with when they served it. */
const PositionRow = ({
  position,
  separated,
}: {
  position: PositionCoverage;
  separated: boolean;
}) => {
  const [expanded, setExpanded] = useState(false);
  const { depth, name, people } = position;
  const depthText = describePositionDepth(position);
  const isEmpty = people.length === 0;
  return (
    <View>
      {separated ? (
        <Hairline color={colors.hairlineSubtle} inset={Spacing.lg} />
      ) : null}
      <Pressable
        accessibilityLabel={`${name}, ${depthText}`}
        accessibilityRole={isEmpty ? "text" : "button"}
        accessibilityState={isEmpty ? undefined : { expanded }}
        disabled={isEmpty}
        onPress={() => {
          setExpanded(!expanded);
        }}
        style={({ pressed }) => [
          styles.position,
          pressed ? pressedStyle : null,
        ]}
        testID={peopleTestIds.coveragePosition(position.id)}
      >
        <View style={styles.title}>
          <AppText
            color={depth === "idle" ? colors.inkSecondary : colors.ink}
            font="rowTitleEmphasized"
            style={styles.titleText}
          >
            {name}
          </AppText>
          <AppText
            color={
              depth === "single" ? toneColors.pending.text : colors.inkSecondary
            }
            font="meta"
            tabular
            weight={depth === "single" ? "medium" : undefined}
          >
            {depthText}
          </AppText>
          {isEmpty ? null : (
            <Glyph
              color={colors.inkTertiary}
              symbol={expanded ? "chevronDown" : "chevronRight"}
              size={12}
            />
          )}
        </View>
        {isEmpty || expanded ? null : (
          <AppText color={colors.inkSecondary} font="meta" numberOfLines={2}>
            {people.map(({ person, active }, index) => (
              <AppText
                color={active ? colors.ink : colors.inkTertiary}
                font="meta"
                key={person.id}
              >
                {index === 0 ? person.name : `, ${person.name}`}
              </AppText>
            ))}
          </AppText>
        )}
      </Pressable>
      {expanded ? (
        <View style={styles.people}>
          {people.map((entry) => (
            <PersonRow
              entry={entry}
              key={entry.person.id}
              loading={depth === "loading"}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
};

const matchesPosition = (position: PositionCoverage, query: string): boolean =>
  normalizeQuery(
    [position.name, ...position.people.map(({ person }) => person.name)].join(
      " "
    )
  ).includes(query);

const TeamCoverage = ({
  team,
  isOnly,
  rows,
  query,
  todayKey,
}: {
  team: RosterTeam;
  /** The summary above already names the only team. */
  isOnly: boolean;
  /** The scope's rows; the team's own are picked out here. */
  rows: readonly PeopleRow[];
  query: string;
  todayKey: string;
}) => {
  const context = useProductClient();
  const { data, error, isFetching, refetch } = useVisibleQuery(
    peopleReads.teamPositions(context, team.id)
  );
  const coverage = useMemo(() => {
    const personIds = new Set(team.personIds);
    return data === undefined
      ? undefined
      : computeTeamCoverage(
          team.id,
          data.positions,
          rows.filter((row) => personIds.has(row.person.id)),
          todayKey
        );
  }, [data, rows, team, todayKey]);
  const shown = coverage?.filter((position) =>
    matchesPosition(position, query)
  );
  if (query !== "" && shown?.length === 0) {
    return (
      <View style={styles.header}>
        {isOnly ? null : <SectionHeader title={teamLabel(team)} />}
        <AppText color={colors.inkSecondary} font="meta">
          No position or person here matches this search.
        </AppText>
      </View>
    );
  }
  const isSettled =
    coverage !== undefined &&
    coverage.length > 0 &&
    coverage.every(({ depth }) => depth !== "loading");
  let body: ReactNode;
  if (shown !== undefined) {
    body =
      shown.length === 0 ? (
        <View style={styles.position}>
          <AppText color={colors.inkSecondary} font="rowDetail">
            This team has no positions.
          </AppText>
        </View>
      ) : (
        shown.map((position, index) => (
          <PositionRow
            key={position.id}
            position={position}
            separated={index > 0}
          />
        ))
      );
  } else if (error === null) {
    body = (
      <>
        <SkeletonRow showsAvatar={false} />
        <SkeletonRow showsAvatar={false} titleWidth={110} />
        <SkeletonRow showsAvatar={false} titleWidth={160} />
      </>
    );
  } else {
    body = (
      <View style={styles.banner}>
        <InfoBanner
          action={
            <PillButton
              disabled={isFetching}
              kind="outline"
              onPress={() => {
                void refetch();
              }}
              size="small"
              title="Retry"
            />
          }
          message={`Positions failed to load. ${failureMessage(error)}`}
          tone="destructive"
        />
      </View>
    );
  }
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        {isOnly ? null : <SectionHeader title={teamLabel(team)} />}
        {isSettled ? (
          <AppText color={colors.inkSecondary} font="meta">
            {describeTeamCoverage(coverage)}
          </AppText>
        ) : null}
      </View>
      <SurfaceCard padding="none" style={styles.card}>
        {body}
      </SurfaceCard>
    </View>
  );
};

/** Coverage reads one team at a time, so All teams asks which. */
const TeamChoice = ({
  teams,
  query,
  onChoose,
}: {
  teams: readonly RosterTeam[];
  query: string;
  onChoose: (teamId: string) => void;
}) => {
  const shown = teams.filter((team) =>
    normalizeQuery(teamLabel(team)).includes(query)
  );
  if (shown.length === 0) {
    return (
      <EmptyState
        artwork="people"
        description="No team matches this search."
        title="No matches"
      />
    );
  }
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <SectionHeader title="Choose a team" />
      </View>
      <SurfaceCard padding="none" style={styles.card}>
        {shown.map((team, index) => (
          <View key={team.id}>
            {index === 0 ? null : (
              <Hairline color={colors.hairlineSubtle} inset={Spacing.lg} />
            )}
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onChoose(team.id);
              }}
              style={({ pressed }) => [
                styles.position,
                pressed ? pressedStyle : null,
              ]}
              testID={peopleTestIds.coverageTeam(team.id)}
            >
              <View style={styles.title}>
                <AppText
                  color={colors.ink}
                  font="rowTitleEmphasized"
                  style={styles.titleText}
                >
                  {teamLabel(team)}
                </AppText>
                <Glyph
                  color={colors.inkTertiary}
                  size={12}
                  symbol="chevronRight"
                />
              </View>
              <AppText color={colors.inkSecondary} font="meta" tabular>
                {peopleCount(team.personIds.length)}
              </AppText>
            </Pressable>
          </View>
        ))}
      </SurfaceCard>
    </View>
  );
};

/**
 * How many people each position can count on, and where one absence leaves nobody (the web's
 * Coverage view). Search matches positions and people.
 */
export const CoverageView = ({
  model,
  dashboard,
}: {
  model: PeopleDashboardModel;
  dashboard: PeopleDashboard;
}) => {
  const query = normalizeQuery(model.searchText);
  if (model.scopeTeams === null) {
    return (
      <TeamChoice
        onChoose={(teamId) => {
          model.selectScope(teamScope(teamId));
        }}
        query={query}
        teams={dashboard.teams}
      />
    );
  }
  const { scopeTeams } = model;
  return scopeTeams.map((team) => (
    <TeamCoverage
      isOnly={scopeTeams.length === 1}
      key={team.id}
      query={query}
      rows={dashboard.scopeRows}
      team={team}
      todayKey={model.todayKey}
    />
  ));
};
