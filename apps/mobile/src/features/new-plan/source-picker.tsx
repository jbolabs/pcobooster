import { Stack } from "expo-router";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  TextInput,
} from "react-native";
import { initialWindowMetrics } from "react-native-safe-area-context";

import { colors } from "../../design/colors";
import { Radius, Spacing } from "../../design/metrics";
import type { PlanSource } from "./source";
import { SourceList } from "./source-list";
import type { PlanSources } from "./use-plan-sources";

/** A full-height sheet starts below the status bar; the keyboard is measured from the screen's top. */
const SHEET_TOP = initialWindowMetrics?.insets.top ?? 0;

const styles = StyleSheet.create({
  content: { gap: Spacing.xl, padding: Spacing.lg },
  root: { backgroundColor: colors.surfaceCanvas, flex: 1 },
  search: {
    backgroundColor: colors.surfaceSecondary,
    borderCurve: "continuous",
    borderRadius: Radius.control,
    color: colors.ink,
    fontSize: 17,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
});

/** The New plan sheet while a plan or template to start from is being chosen. */
export const SourcePicker = ({
  sources,
  selected,
  onSelect,
  onBack,
}: {
  sources: PlanSources;
  selected: PlanSource | undefined;
  onSelect: (source: PlanSource) => void;
  onBack: () => void;
}) => {
  const [search, setSearch] = useState("");
  return (
    // The list's own keyboard insets jump it under the header while results are tapped.
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={SHEET_TOP}
      style={styles.root}
    >
      <Stack.Screen
        options={{
          title: "Start from",
          unstable_headerLeftItems: () => [
            {
              type: "button",
              label: "Back",
              icon: { type: "sfSymbol", name: "chevron.backward" },
              onPress: onBack,
            },
          ],
          unstable_headerRightItems: () => [],
        }}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        testID="new-plan-sources"
      >
        <TextInput
          accessibilityLabel="Search templates and plans to start from"
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
          onChangeText={setSearch}
          placeholder="Search"
          placeholderTextColor={colors.inkTertiary}
          returnKeyType="search"
          style={styles.search}
          testID="new-plan-search"
          value={search}
        />
        <SourceList
          onSelect={onSelect}
          search={search.trim()}
          selected={selected}
          sources={sources}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
};
