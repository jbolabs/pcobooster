import type { peopleSearchResultSchema } from "@pcobooster/contracts/http/people-schemas";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { useProductClient } from "../../app-shell/queries";
import { useVisibleQuery as useQuery } from "../../app-shell/visible-queries";
import { Hairline } from "../../components/hairline";
import { PersonAvatar } from "../../components/person-avatar";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { EditorSheet } from "../plan/editor-sheet";
import { ReadStatus } from "../plan/read-status";
import { assignReads } from "./reads";

const styles = StyleSheet.create({
  input: {
    color: colors.ink,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 17,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  name: { flex: 1 },
});

const MIN_SEARCH_LENGTH = 2;

export const SomeoneElse = ({
  onClose,
  onPick,
}: {
  onClose: () => void;
  onPick: (person: typeof peopleSearchResultSchema.Type) => void;
}) => {
  const context = useProductClient();
  const [text, setText] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(text.trim());
    }, 150);
    return () => {
      clearTimeout(timer);
    };
  }, [text]);
  const results = useQuery({
    ...assignReads.search(context, debounced),
    enabled: debounced.length >= MIN_SEARCH_LENGTH,
  });
  const typed = text.trim();
  const tooShort = typed.length < MIN_SEARCH_LENGTH;
  const people = debounced === typed && !tooShort ? results.data : undefined;
  return (
    <EditorSheet title="Someone else" onClose={onClose}>
      <TextInput
        accessibilityLabel="Search people"
        testID="assign-search-people"
        placeholder="Search people"
        placeholderTextColor={colors.inkTertiary}
        value={text}
        onChangeText={setText}
        maxLength={80}
        style={styles.input}
        autoFocus
      />
      {tooShort || people !== undefined ? null : (
        <ReadStatus
          error={results.error}
          retry={() => {
            void results.refetch();
          }}
        />
      )}
      {people?.length === 0 ? (
        <AppText font="rowDetail" color={colors.inkSecondary}>
          No people found
        </AppText>
      ) : null}
      {people === undefined || people.length === 0 ? null : (
        <SurfaceCard padding="none">
          {people.map((person, index) => (
            <View key={person.id}>
              {index === 0 ? null : <Hairline inset={16} trailing={16} />}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Add ${person.fullName}`}
                style={({ pressed }) => [
                  styles.row,
                  pressed ? { backgroundColor: colors.surfaceHighlight } : null,
                ]}
                onPress={() => {
                  onPick(person);
                  onClose();
                }}
              >
                <PersonAvatar
                  name={person.fullName}
                  photoUrl={person.photoThumbnailUrl}
                />
                <AppText font="rowTitleEmphasized" style={styles.name}>
                  {person.fullName}
                </AppText>
              </Pressable>
            </View>
          ))}
        </SurfaceCard>
      )}
    </EditorSheet>
  );
};
