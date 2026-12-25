import type { ReactNode } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { BottomActionBar } from "../../components/bottom-action-bar";
import type { GlassAction } from "../../components/glass-button";
import { Glyph } from "../../components/glyph";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";

export const EditorSection = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <View style={{ gap: 8 }}>
    <AppText font="sectionLabel" color={colors.inkSecondary}>
      {title}
    </AppText>
    <SurfaceCard contentStyle={{ gap: 12 }}>{children}</SurfaceCard>
  </View>
);

const CLOSE_ICON_SIZE = 17;
const CLOSE_PADDING = 12;

/** A sheet's centered title and its close button. */
export const SheetHeader = ({
  title,
  onClose,
}: {
  title: string;
  onClose: () => void;
}) => (
  <View
    style={{
      flexDirection: "row",
      alignItems: "center",
      padding: 16,
      minHeight: 60,
    }}
  >
    {/* As wide as the close button, so the title sits in the middle. */}
    <View style={{ width: CLOSE_ICON_SIZE + CLOSE_PADDING * 2 }} />
    <AppText font="cardTitle" style={{ flex: 1, textAlign: "center" }}>
      {title}
    </AppText>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Close"
      testID="plan-editor-close"
      onPress={onClose}
      style={{
        alignItems: "center",
        padding: CLOSE_PADDING,
        width: CLOSE_ICON_SIZE + CLOSE_PADDING * 2,
        borderRadius: 999,
        backgroundColor: colors.surfaceSecondary,
      }}
    >
      <Glyph symbol="close" size={CLOSE_ICON_SIZE} color={colors.ink} />
    </Pressable>
  </View>
);

const NO_ACTIONS: readonly GlassAction[] = [];

export const EditorSheet = ({
  title,
  children,
  onClose,
  actions = NO_ACTIONS,
  holdsDismiss = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  actions?: readonly GlassAction[];
  /** Keeps the sheet from swiping away while closing must ask first (Swift `interactiveDismissDisabled`). */
  holdsDismiss?: boolean;
}) => (
  <Modal
    visible
    animationType="slide"
    presentationStyle="pageSheet"
    allowSwipeDismissal={!holdsDismiss}
    onRequestClose={onClose}
  >
    {/* The sheet covers the tab bar, so it measures its own safe area. */}
    <SafeAreaProvider style={{ backgroundColor: colors.surfaceCanvas }}>
      <SheetHeader title={title} onClose={onClose} />
      <ScrollView
        // Scrolls the field being typed in above the keyboard.
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 32 }}
      >
        {children}
      </ScrollView>
      {actions.length > 0 ? <BottomActionBar actions={actions} /> : null}
    </SafeAreaProvider>
  </Modal>
);
