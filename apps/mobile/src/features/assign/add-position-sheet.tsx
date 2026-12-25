import { positionsToAdd } from "@pcobooster/planning-center-models/add-position";
import type { NewPosition } from "@pcobooster/planning-center-models/add-position";
import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { Fragment, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { useProductClient } from "../../app-shell/queries";
import { useVisibleQuery as useQuery } from "../../app-shell/visible-queries";
import { Glyph } from "../../components/glyph";
import { Hairline } from "../../components/hairline";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Metrics, Spacing } from "../../design/metrics";
import type { AppSymbolName } from "../../design/symbols";
import { rosterAccess } from "../plan/access";
import { EditorNote, EditorSheet } from "../plan/editor-sheet";
import { positionSymbol } from "../plan/position-symbol";
import { ReadStatus } from "../plan/read-status";
import { planReads } from "../plan/reads";

const SYMBOL_SIZE = 18;
/** Wide enough for every position's symbol, so the names line up. */
const SYMBOL_WIDTH = 24;

const styles = StyleSheet.create({
  field: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 12,
    color: colors.ink,
    fontSize: 17,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  name: { flex: 1 },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.md,
    minHeight: Metrics.minimumTapTarget,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  symbol: { alignItems: "center", width: SYMBOL_WIDTH },
  team: { gap: Spacing.sm },
});

const ChoiceRow = ({
  title,
  symbol,
  testID,
  onPress,
}: {
  title: string;
  symbol: AppSymbolName;
  testID?: string;
  onPress: () => void;
}) => (
  <Pressable
    accessibilityLabel={title}
    accessibilityRole="button"
    onPress={onPress}
    style={({ pressed }) => [
      styles.row,
      pressed ? { backgroundColor: colors.surfaceHighlight } : null,
    ]}
    testID={testID}
  >
    <View style={styles.symbol}>
      <Glyph color={colors.inkSecondary} size={SYMBOL_SIZE} symbol={symbol} />
    </View>
    <AppText font="rowTitle" style={styles.name}>
      {title}
    </AppText>
  </Pressable>
);

/**
 * Picks a position the plan doesn't have yet: one of `team`'s or a typed name, or without a
 * team, one from any team that isn't on the plan.
 */
export const AddPositionSheet = ({
  serviceTypeId,
  groups,
  team,
  onClose,
  onAdd,
}: {
  serviceTypeId: string;
  groups: readonly TeamPositionGroup[];
  team?: Pick<TeamPositionGroup, "teamId" | "teamName">;
  onClose: () => void;
  onAdd: (position: NewPosition) => void;
}) => {
  const context = useProductClient();
  const positions = useQuery(planReads.positions(context, serviceTypeId));
  const [text, setText] = useState("");
  const typed = text.trim();
  const access = useQuery(planReads.access(context));
  const { canScheduleTeam } = rosterAccess(access.data, serviceTypeId, false);
  const teams = (positions.data ?? []).filter(({ teamId }) =>
    canScheduleTeam(teamId)
  );
  const offered = positionsToAdd(teams, groups, {
    teamId: team?.teamId ?? null,
    search: text,
  });
  const listed = offered.flatMap((group) =>
    group.positions.map(({ id, name }): NewPosition => ({
      teamId: group.teamId,
      teamName: group.teamName,
      name,
      id,
    }))
  );
  const exact = listed.find(
    ({ name }) => name.toLowerCase() === typed.toLowerCase()
  );
  const custom =
    team === undefined || typed === "" || exact !== undefined
      ? undefined
      : { teamId: team.teamId, teamName: team.teamName, name: typed };
  const submitted = exact ?? custom;
  const onlyTheirTeams = teams.length < (positions.data ?? []).length;
  const teamsOnPlan = onlyTheirTeams
    ? "Every team you lead is on this plan"
    : "Every team is on this plan";
  const emptyNote =
    team === undefined ? teamsOnPlan : "Every position is on this plan";
  const isEmpty =
    positions.data !== undefined &&
    offered.length === 0 &&
    custom === undefined;
  return (
    <EditorSheet
      title={team === undefined ? "Add team" : "Add position"}
      onClose={onClose}
    >
      <TextInput
        accessibilityLabel={
          team === undefined ? "Search positions" : "Position name"
        }
        autoCapitalize="words"
        autoCorrect={false}
        onChangeText={setText}
        onSubmitEditing={() => {
          if (submitted !== undefined) {
            onAdd(submitted);
          }
        }}
        placeholder={team === undefined ? "Search positions" : "Position name"}
        placeholderTextColor={colors.inkTertiary}
        returnKeyType="done"
        style={styles.field}
        testID="assign-position-name"
        value={text}
      />
      {offered.map((group) => (
        <View key={group.teamId} style={styles.team}>
          {team === undefined ? (
            <EditorNote font="sectionLabel">{group.teamName}</EditorNote>
          ) : null}
          <SurfaceCard padding="none">
            {group.positions.map(({ id, name }, index) => (
              <Fragment key={id}>
                {index === 0 ? null : (
                  <Hairline inset={Spacing.lg + SYMBOL_WIDTH + Spacing.md} />
                )}
                <ChoiceRow
                  onPress={() => {
                    onAdd({
                      teamId: group.teamId,
                      teamName: group.teamName,
                      name,
                      id,
                    });
                  }}
                  symbol={positionSymbol(name, group.teamName)}
                  testID={`add-position-${id}`}
                  title={name}
                />
              </Fragment>
            ))}
          </SurfaceCard>
        </View>
      ))}
      {custom === undefined ? null : (
        <SurfaceCard padding="none">
          <ChoiceRow
            onPress={() => {
              onAdd(custom);
            }}
            symbol="add"
            testID="assign-position-add"
            title={`Add “${typed}”`}
          />
        </SurfaceCard>
      )}
      {positions.data === undefined ? (
        <ReadStatus
          error={positions.error}
          retry={() => {
            void positions.refetch();
          }}
        />
      ) : null}
      {isEmpty ? (
        <EditorNote>
          {typed === "" ? emptyNote : "No positions found"}
        </EditorNote>
      ) : null}
    </EditorSheet>
  );
};
