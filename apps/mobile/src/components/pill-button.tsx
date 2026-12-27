import { useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions } from "react-native";
import type { ColorValue } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";

import { AppText } from "../design/app-text";
import { colors, tokenColor } from "../design/colors";
import { Metrics, Radius, Spacing } from "../design/metrics";
import { CssCurves } from "../design/motion";
import { Motion } from "../design/motion-tokens";
import type { AppSymbolName } from "../design/symbols";
import { useAccessibilityTextSize } from "../design/text-size";
import { fontSize } from "../design/typography";
import type { FontName, FontWeight, TextStyleName } from "../design/typography";
import { Glyph } from "./glyph";

export type PillKind =
  | "primary"
  | "secondary"
  | "outline"
  | "plain"
  | "destructive";
export type PillSize = "small" | "regular" | "large";

const sizes: Record<
  PillSize,
  {
    readonly minHeight: number;
    readonly paddingHorizontal: number;
    readonly font: FontName | TextStyleName;
    readonly weight: FontWeight;
  }
> = {
  /** 28 pt, inline row actions. */
  small: {
    minHeight: 28,
    paddingHorizontal: Spacing.md,
    font: "subheadline",
    weight: "medium",
  },
  /** 36 pt (web default `h-9`). */
  regular: {
    minHeight: 36,
    paddingHorizontal: Spacing.lg,
    font: "subheadline",
    weight: "medium",
  },
  /** 50 pt, full-width bottom actions on iPhone. */
  large: {
    minHeight: Metrics.bottomActionHeight,
    paddingHorizontal: Spacing.xl,
    font: "body",
    weight: "semibold",
  },
};

const PRESSED_PRIMARY_OPACITY = 0.85;
const DESTRUCTIVE_FILL_OPACITY = 0.1;
const DESTRUCTIVE_PRESSED_OPACITY = 0.2;
const DISABLED_OPACITY = 0.5;
const PRESSED_SCALE = 0.98;
/** Icon beside the title, `imageScale(.small)`. */
const ICON_SCALE = 0.8;

const foreground: Record<PillKind, ColorValue> = {
  primary: colors.onInkFill,
  secondary: colors.ink,
  outline: colors.ink,
  plain: colors.ink,
  destructive: colors.destructive,
};

const background = (kind: PillKind, pressed: boolean): ColorValue => {
  switch (kind) {
    case "primary": {
      return pressed
        ? tokenColor("inkFill", PRESSED_PRIMARY_OPACITY)
        : colors.inkFill;
    }
    case "secondary": {
      return pressed ? colors.surfaceHighlight : colors.surfaceSecondary;
    }
    case "outline":
    case "plain": {
      return pressed ? colors.surfaceHighlight : "transparent";
    }
    case "destructive": {
      return tokenColor(
        "destructive",
        pressed ? DESTRUCTIVE_PRESSED_OPACITY : DESTRUCTIVE_FILL_OPACITY
      );
    }
    default: {
      return kind satisfies never;
    }
  }
};

const styles = StyleSheet.create({
  pill: {
    alignItems: "center",
    alignSelf: "flex-start",
    borderCurve: "continuous",
    borderRadius: Radius.capsule,
    flexDirection: "row",
    gap: 6,
    justifyContent: "center",
  },
  wide: { alignSelf: "stretch" },
  wrapping: {
    flexShrink: 1,
    paddingVertical: Spacing.sm,
    textAlign: "center",
  },
});

/** How far a round button grows with the text, so two still fit beside a title. */
const ROUND_MAX_SCALE = 1.5;

/** The button's height and its symbol's size, which grow with the text. */
const usePillSize = (size: PillSize, isRound: boolean) => {
  const { fontScale } = useWindowDimensions();
  const { font, minHeight } = sizes[size];
  const growth = Math.max(1, fontScale);
  const roundGrowth = Math.min(growth, ROUND_MAX_SCALE);
  return {
    minHeight: isRound ? minHeight * roundGrowth : minHeight,
    symbolSize: fontSize(font) * ICON_SCALE * (isRound ? roundGrowth : growth),
  };
};

/** One line, except across a full width at the largest text sizes, where a second line fits. */
const PillTitle = ({
  children,
  color,
  size,
  wide,
}: {
  children: string;
  color: ColorValue;
  size: PillSize;
  wide: boolean;
}) => {
  const wraps = useAccessibilityTextSize() && wide;
  return (
    <AppText
      color={color}
      font={sizes[size].font}
      numberOfLines={wraps ? 2 : 1}
      style={wraps ? styles.wrapping : null}
      weight={sizes[size].weight}
    >
      {children}
    </AppText>
  );
};

interface PillButtonProps {
  readonly title: string;
  readonly onPress: () => void;
  readonly kind?: PillKind;
  readonly size?: PillSize;
  readonly symbol?: AppSymbolName;
  readonly disabled?: boolean;
  /** Full width (bottom actions). */
  readonly wide?: boolean;
  /**
   * Only `symbol`, in a round button as wide as the pill is tall; `title` stays the accessibility
   * label. For compact paired controls such as previous and next.
   */
  readonly iconOnly?: boolean;
  readonly accessibilityHint?: string;
  readonly testID?: string;
}

/**
 * Capsule buttons for the content layer (inside cards, rows, and empty states), matching the web
 * variants: `primary` is the green pill, one a screen; `secondary` a quiet sage fill, `outline` a
 * hairline capsule, `plain` the title alone, `destructive` red text on a soft red fill. Floating controls use glass instead
 * (`GlassButton`). Press feedback moves the button; the pressed fill changes instantly.
 */
export const PillButton = ({
  title,
  onPress,
  kind = "primary",
  size = "regular",
  symbol,
  disabled = false,
  wide = false,
  iconOnly = false,
  accessibilityHint,
  testID,
}: PillButtonProps) => {
  const [pressed, setPressed] = useState(false);
  const reduceMotion = useReducedMotion();
  const metrics = sizes[size];
  const { minHeight, symbolSize } = usePillSize(size, iconOnly);
  // Most sizes are shorter than a tap target; the slop makes up the difference. A title is wide
  // enough already, and slop beside it would reach into the next button.
  const slop = Math.max(0, (Metrics.minimumTapTarget - minHeight) / 2);
  const ink = foreground[kind];
  const isPressed = pressed && !disabled;
  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityLabel={title}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={iconOnly ? slop : { top: slop, bottom: slop }}
      onPress={onPress}
      onPressIn={() => {
        setPressed(true);
      }}
      onPressOut={() => {
        setPressed(false);
      }}
      style={wide ? styles.wide : null}
      testID={testID}
    >
      <Animated.View
        style={[
          styles.pill,
          wide ? styles.wide : null,
          {
            backgroundColor: background(kind, isPressed),
            borderColor: colors.hairline,
            borderWidth: kind === "outline" ? StyleSheet.hairlineWidth : 0,
            minHeight,
            opacity: disabled ? DISABLED_OPACITY : 1,
            paddingHorizontal: iconOnly ? 0 : metrics.paddingHorizontal,
            width: iconOnly ? minHeight : undefined,
            transform: [
              { translateY: isPressed ? 1 : 0 },
              { scale: isPressed && !reduceMotion ? PRESSED_SCALE : 1 },
            ],
            transitionDuration: reduceMotion ? 0 : Motion.press,
            transitionProperty: "transform",
            transitionTimingFunction: CssCurves.snappy,
          },
        ]}
      >
        {symbol === undefined ? null : (
          <Glyph
            color={ink}
            size={symbolSize}
            symbol={symbol}
            weight="medium"
          />
        )}
        {iconOnly ? null : (
          <PillTitle color={ink} size={size} wide={wide}>
            {title}
          </PillTitle>
        )}
      </Animated.View>
    </Pressable>
  );
};
