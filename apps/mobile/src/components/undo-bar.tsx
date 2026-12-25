import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  AccessibilityInfo,
  AppState,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

import { AppText } from "../design/app-text";
import { colors, tokenColor } from "../design/colors";
import { playHaptic } from "../design/haptics";
import { Spacing } from "../design/metrics";
import { useIsAccessibilitySize } from "../design/use-accessibility-size";
import { UNDO_WINDOW_MS, UndoClearanceContext, UndoContext } from "../lib/undo";
import type { OfferUndo, Undoable } from "../lib/undo";
import { TapShield } from "./tap-shield";

const MAX_WIDTH = 520;
/** Clear of the tab bar. */
const BOTTOM = 110;
/** Clear of the tab bar and the floating buttons over it. */
const BOTTOM_ABOVE_BUTTONS = 160;
const HEIGHT = 50;
const PRESSED_OPACITY = 0.85;

const styles = StyleSheet.create({
  place: {
    alignItems: "center",
    bottom: BOTTOM,
    left: Spacing.lg,
    position: "absolute",
    right: Spacing.lg,
  },
  aboveButtons: { bottom: BOTTOM_ABOVE_BUTTONS },
  entrance: { maxWidth: MAX_WIDTH, width: "100%" },
  bar: {
    alignItems: "center",
    borderCurve: "continuous",
    // A capsule on one line; a taller message keeps its text inside the corners.
    borderRadius: HEIGHT / 2,
    flexDirection: "row",
    gap: Spacing.lg,
    minHeight: HEIGHT,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm,
  },
  message: { flexShrink: 1, flexGrow: 1 },
  stacked: {
    alignItems: "stretch",
    flexDirection: "column",
    gap: Spacing.xs,
    paddingVertical: Spacing.lg,
  },
});

/** What just went, and the way to get it back. Ink on every appearance, so it reads as new. */
export const UndoBar = ({
  message,
  onUndo,
  testID,
  aboveButtons = false,
}: {
  message: string;
  onUndo: () => void;
  testID: string;
  aboveButtons?: boolean;
}) => {
  const stacked = useIsAccessibilitySize();
  return (
    <View
      pointerEvents="box-none"
      style={[styles.place, aboveButtons && styles.aboveButtons]}
    >
      <Animated.View
        entering={FadeIn}
        exiting={FadeOut}
        style={styles.entrance}
      >
        <Pressable
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={`${message}. Undo`}
          onPress={onUndo}
          style={({ pressed }) => [
            styles.bar,
            stacked && styles.stacked,
            {
              backgroundColor: pressed
                ? tokenColor("inkFill", PRESSED_OPACITY)
                : colors.inkFill,
            },
          ]}
        >
          <View style={styles.message}>
            <AppText font="rowTitle" color={colors.onInkFill}>
              {message}
            </AppText>
          </View>
          <AppText font="rowTitleEmphasized" color={colors.onInkFill}>
            Undo
          </AppText>
        </Pressable>
      </Animated.View>
    </View>
  );
};

interface Offer {
  readonly id: number;
  readonly message: string;
  readonly change: Undoable;
}

/**
 * Provides `useOfferUndo()` and draws the offer over whichever screen comes next, since the sheet
 * that made the change usually closes. One offer at a time: a new one sends the last. Leaving the
 * app or the account sends it too.
 */
export const UndoProvider = ({ children }: { children: ReactNode }) => {
  const [offer, setOffer] = useState<Offer | null>(null);
  const [presses, setPresses] = useState(0);
  const [buttonBars, setButtonBars] = useState(0);
  const current = useRef<Offer | null>(null);
  const nextId = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clear = useCallback(() => {
    setButtonBars((count) => count + 1);
    return () => {
      setButtonBars((count) => count - 1);
    };
  }, []);

  const end = useCallback((id: number) => {
    if (current.current?.id !== id) {
      return;
    }
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    current.current = null;
    setOffer(null);
  }, []);

  const show = useCallback<OfferUndo>(
    (message, change) => {
      current.current?.change.send();
      if (timer.current !== null) {
        clearTimeout(timer.current);
      }
      nextId.current += 1;
      const next = { id: nextId.current, message, change };
      current.current = next;
      setOffer(next);
      setPresses(next.id);
      playHaptic("success");
      AccessibilityInfo.announceForAccessibility(`${message}. Undo available`);
      timer.current = setTimeout(() => {
        change.send();
      }, UNDO_WINDOW_MS);
      void (async () => {
        await change.released;
        end(next.id);
      })();
    },
    [end]
  );

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "background") {
        current.current?.change.send();
      }
    });
    return () => {
      subscription.remove();
      if (timer.current !== null) {
        clearTimeout(timer.current);
      }
      current.current?.change.send();
    };
  }, []);

  return (
    <UndoContext value={show}>
      <UndoClearanceContext value={clear}>{children}</UndoClearanceContext>
      {presses === 0 ? null : <TapShield key={`shield-${presses}`} />}
      {offer === null ? null : (
        <UndoBar
          key={`offer-${offer.id}`}
          message={offer.message}
          testID="undo"
          aboveButtons={buttonBars > 0}
          onUndo={() => {
            offer.change.undo();
          }}
        />
      )}
    </UndoContext>
  );
};
