import type { NativeStackNavigationOptions } from "expo-router";
import { Stack } from "expo-router";
import {
  PlatformColor,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";

import { isPad } from "../../app-shell/is-pad";
import { Glyph } from "../../components/glyph";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { useIsAccessibilitySize } from "../../design/use-accessibility-size";
import { planMenuItems } from "./plan-menu-items";
import type { PlanSegment } from "./reads";

/** The header keeps its height, so its text grows only a little, as in iOS's own headers. */
const HEADER_MAX_SCALE = 1.2;
/** Leaves room beside the name for Back, Add and More; without it they fold into one menu. */
const HEADER_BUTTONS_WIDTH = 204;
/** iOS gives the buttons more room at the largest text sizes. */
const LARGE_TEXT_BUTTONS_WIDTH = 244;
const HEADER_TITLE_MAX_WIDTH = 240;

const secondary = PlatformColor("secondaryLabel");
const styles = StyleSheet.create({
  loading: { opacity: 0 },
  title: { justifyContent: "center" },
  // Shortens the name instead of pushing the arrow out.
  titleText: { flexShrink: 1 },
  titleRow: { alignItems: "center", flexDirection: "row", gap: 8 },
  chevron: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: PlatformColor("secondarySystemFill"),
    borderRadius: 8.5,
    height: 17,
    width: 17,
  },
});
/**
 * The plan's name and date, which open the plan menu. iPhone shows it in the header; iPad on the
 * page, because the tabs share the header there and push it out.
 */
export const PlanTitle = ({
  title,
  subtitle,
  onMenu,
}: {
  title: string;
  subtitle: string;
  onMenu: () => void;
}) => {
  const { width } = useWindowDimensions();
  const largeText = useIsAccessibilitySize();
  const maxFontSizeMultiplier = isPad ? undefined : HEADER_MAX_SCALE;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}`}
      accessibilityHint="Switch plans"
      onPress={onMenu}
      // Holds its place, unseen, until the name loads.
      disabled={title === ""}
      accessibilityElementsHidden={title === ""}
      style={[
        styles.title,
        isPad
          ? null
          : {
              maxWidth: Math.min(
                HEADER_TITLE_MAX_WIDTH,
                width -
                  (largeText ? LARGE_TEXT_BUTTONS_WIDTH : HEADER_BUTTONS_WIDTH)
              ),
            },
        title === "" ? styles.loading : null,
      ]}
    >
      <View style={styles.titleRow}>
        <AppText
          font="subheadline"
          weight="semibold"
          maxFontSizeMultiplier={maxFontSizeMultiplier}
          numberOfLines={1}
          style={styles.titleText}
        >
          {title}
        </AppText>
        <View style={styles.chevron}>
          <Glyph
            symbol="chevronDown"
            size={9}
            color={secondary}
            weight="bold"
          />
        </View>
      </View>
      <AppText
        font="caption"
        color={secondary}
        maxFontSizeMultiplier={maxFontSizeMultiplier}
        numberOfLines={1}
        style={{ marginTop: -1 }}
      >
        {subtitle}
      </AppText>
    </Pressable>
  );
};

const toolbarOptions = ({
  header,
  segment,
  onTitleMenu,
  onCollapse,
  onExpand,
  onEarlierTeam,
  onEditTitles,
  onOpenBrief,
  onOpenPlanningCenter,
  rightItems,
}: {
  header: { title: string; subtitle: string };
  segment: PlanSegment;
  onTitleMenu: () => void;
  onCollapse: () => void;
  onExpand: () => void;
  onEarlierTeam?: () => void;
  onEditTitles?: () => void;
  onOpenBrief?: () => void;
  onOpenPlanningCenter?: () => void;
  rightItems?: NativeStackNavigationOptions["unstable_headerRightItems"];
}): NativeStackNavigationOptions => ({
  title: "",
  headerStyle: { backgroundColor: colors.surfaceCanvas },
  headerBackVisible: true,
  unstable_headerLeftItems: () =>
    isPad
      ? []
      : [
          {
            type: "custom",
            hidesSharedBackground: true,
            element: <PlanTitle {...header} onMenu={onTitleMenu} />,
          },
        ],
  unstable_headerRightItems:
    rightItems ??
    (() =>
      segment !== "Lineup" &&
      onEditTitles === undefined &&
      onOpenBrief === undefined &&
      onOpenPlanningCenter === undefined
        ? []
        : [
            {
              type: "menu",
              label: "More",
              accessibilityLabel: "Plan options",
              icon: { type: "sfSymbol", name: "ellipsis" },
              menu: {
                // An action isn't a choice: a single-choice menu ticks the last one used.
                multiselectable: true,
                items: planMenuItems({
                  segment,
                  onCollapse,
                  onExpand,
                  onEarlierTeam,
                  onEditTitles,
                  onOpenBrief,
                  onOpenPlanningCenter,
                }),
              },
            },
          ]),
});

export const PlanToolbar = (props: Parameters<typeof toolbarOptions>[0]) => (
  <Stack.Screen options={toolbarOptions(props)} />
);
