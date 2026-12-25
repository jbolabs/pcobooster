import type { PlanNoteCategory } from "@pcobooster/contracts/http/catalog";
import { StyleSheet, View } from "react-native";

import { AppText } from "../../../design/app-text";
import { colors } from "../../../design/colors";
import { Spacing } from "../../../design/metrics";
import { notedTeams } from "./brief-page";

const styles = StyleSheet.create({
  category: {
    gap: Spacing.xs,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  divided: {
    borderTopColor: colors.hairlineSubtle,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});

/** The plan's own notes by category, each with the teams it is for. */
export const BriefNotes = ({
  categories,
}: {
  categories: readonly PlanNoteCategory[];
}) =>
  categories.map(({ id, name, notes }, index) => (
    <View
      key={id}
      accessible
      style={[styles.category, index > 0 ? styles.divided : null]}
    >
      {name === "" ? null : (
        <AppText font="rowDetail" weight="semibold">
          {name}
        </AppText>
      )}
      {notes.map((note) => (
        <View key={note.id}>
          <AppText font="rowDetail">{note.content}</AppText>
          {note.teams.length === 0 ? null : (
            <AppText color={colors.inkSecondary} font="meta">
              {notedTeams(note.teams)}
            </AppText>
          )}
        </View>
      ))}
    </View>
  ));
