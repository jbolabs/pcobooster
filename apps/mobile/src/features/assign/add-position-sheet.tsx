import { useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { BottomActionBar } from "../../components/bottom-action-bar";
import { colors } from "../../design/colors";
import { EditorNote, SheetHeader } from "../plan/editor-sheet";

export const AddPositionSheet = ({
  onClose,
  onAdd,
}: {
  onClose: () => void;
  onAdd: (name: string) => void;
}) => {
  const [name, setName] = useState("");
  const add = () => {
    if (name.trim() !== "") {
      onAdd(name);
    }
  };
  return (
    <Modal
      visible
      presentationStyle="pageSheet"
      animationType="slide"
      onRequestClose={onClose}
    >
      <SafeAreaProvider style={{ backgroundColor: colors.surfaceCanvas }}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <SheetHeader title="Add position" onClose={onClose} />
          <View style={{ flex: 1, padding: 16, gap: 16 }}>
            <EditorNote>
              For this plan only. Planning Center creates it when you schedule
              someone.
            </EditorNote>
            <TextInput
              accessibilityLabel="Position name"
              testID="assign-position-name"
              value={name}
              onChangeText={setName}
              onSubmitEditing={add}
              autoCapitalize="words"
              returnKeyType="done"
              placeholder="Position name"
              placeholderTextColor={colors.inkTertiary}
              style={{
                minHeight: 48,
                paddingHorizontal: 16,
                paddingVertical: 12,
                borderRadius: 14,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: colors.hairline,
                backgroundColor: colors.surfaceCard,
                color: colors.ink,
                fontSize: 17,
              }}
            />
          </View>
          <BottomActionBar
            actions={[
              {
                title: "Add",
                onPress: add,
                disabled: name.trim() === "",
                testID: "assign-position-add",
              },
            ]}
          />
        </KeyboardAvoidingView>
      </SafeAreaProvider>
    </Modal>
  );
};
