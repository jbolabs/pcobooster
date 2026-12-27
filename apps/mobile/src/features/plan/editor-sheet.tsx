import { GlassView } from "expo-glass-effect";
import type { ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { BottomActionBar } from "../../components/bottom-action-bar";
import { EdgeFade } from "../../components/edge-fade";
import type { GlassAction } from "../../components/glass-button";
import { Glyph } from "../../components/glyph";
import { SurfaceCard } from "../../components/surface-card";
import { AppText } from "../../design/app-text";
import type { AppTextProps } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Metrics, Spacing } from "../../design/metrics";
import { hasLiquidGlass } from "../../design/native-glass";
import { SMALLEST_WORD_SCALE } from "../../design/single-word";

/** The system header's close button and grabber, for sheets that draw their own header. */
const CLOSE_ICON_SIZE = 22;
const CLOSE_SIZE = Metrics.minimumTapTarget;
const GRABBER = { height: 4, top: 6, width: 60 } as const;

const styles = StyleSheet.create({
  bar: { zIndex: 1 },
  close: {
    alignItems: "center",
    borderRadius: CLOSE_SIZE / 2,
    height: CLOSE_SIZE,
    justifyContent: "center",
    width: CLOSE_SIZE,
  },
  content: {
    gap: Spacing.xl,
    padding: Spacing.lg,
    paddingBottom: Spacing.xxxl,
  },
  grabber: {
    alignSelf: "center",
    backgroundColor: colors.inkTertiary,
    borderRadius: GRABBER.height / 2,
    height: GRABBER.height,
    opacity: 0.6,
    position: "absolute",
    top: GRABBER.top,
    width: GRABBER.width,
  },
  header: {
    alignItems: "center",
    flexDirection: "row",
    padding: Spacing.lg,
  },
  /** Labels start where the cards' own text does. */
  label: { paddingHorizontal: Spacing.lg },
  solidClose: { backgroundColor: colors.surfaceSecondary },
  title: { flex: 1, textAlign: "center" },
});

/** A line of text between an editor's cards, in line with the text inside them. */
export const EditorNote = ({
  font = "rowDetail",
  color,
  children,
}: Partial<Pick<AppTextProps, "font" | "color">> & {
  children: ReactNode;
}) => (
  <AppText
    color={color ?? colors.inkSecondary}
    font={font}
    style={styles.label}
  >
    {children}
  </AppText>
);

export const EditorSection = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <View style={{ gap: 8 }}>
    <AppText
      color={colors.inkSecondary}
      font="sectionLabel"
      style={styles.label}
      // One long word shrinks to its line at large text; it would break mid-word.
      {...(title.includes(" ")
        ? {}
        : {
            adjustsFontSizeToFit: true,
            minimumFontScale: SMALLEST_WORD_SCALE,
            numberOfLines: 1,
          })}
    >
      {title}
    </AppText>
    <SurfaceCard contentStyle={{ gap: 12 }}>{children}</SurfaceCard>
  </View>
);

/** A sheet's centered title, its close button, and a grabber while it can be swiped away. */
export const SheetHeader = ({
  title,
  onClose,
  showsGrabber = true,
}: {
  title: string;
  onClose: () => void;
  showsGrabber?: boolean;
}) => (
  // Above the content that follows, so the fade covers it.
  <View style={styles.bar}>
    <EdgeFade edge="below" />
    {showsGrabber ? <View style={styles.grabber} /> : null}
    <View style={styles.header}>
      {/* As wide as the close button, so the title sits in the middle. */}
      <View style={{ width: CLOSE_SIZE }} />
      <AppText font="cardTitle" style={styles.title}>
        {title}
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close"
        testID="plan-editor-close"
        onPress={onClose}
      >
        <GlassView
          glassEffectStyle="regular"
          isInteractive
          style={[styles.close, hasLiquidGlass ? undefined : styles.solidClose]}
        >
          <Glyph
            symbol="close"
            size={CLOSE_ICON_SIZE}
            color={colors.ink}
            weight="medium"
          />
        </GlassView>
      </Pressable>
    </View>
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
      <SheetHeader
        title={title}
        onClose={onClose}
        showsGrabber={!holdsDismiss}
      />
      <ScrollView
        // Scrolls the field being typed in above the keyboard.
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        {children}
      </ScrollView>
      {actions.length > 0 ? <BottomActionBar actions={actions} /> : null}
    </SafeAreaProvider>
  </Modal>
);
