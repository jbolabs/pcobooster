import type { NativeStackNavigationOptions } from "expo-router";
import { Stack } from "expo-router";
import { PlatformColor, Pressable, StyleSheet, View } from "react-native";

import { isPad } from "../../app-shell/is-pad";
import { Glyph } from "../../components/glyph";
import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { planMenuItems } from "./plan-menu-items";
import type { PlanSegment } from "./reads";

const secondary = PlatformColor("secondaryLabel");
const styles = StyleSheet.create({
  inHeader: { maxWidth: 240 },
  loading: { opacity: 0 },
  title: { justifyContent: "center" },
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
}) => (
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
      isPad ? null : styles.inHeader,
      title === "" ? styles.loading : null,
    ]}
  >
    <View style={styles.titleRow}>
      <AppText font="subheadline" weight="semibold" numberOfLines={1}>
        {title}
      </AppText>
      <View style={styles.chevron}>
        <Glyph symbol="chevronDown" size={9} color={secondary} weight="bold" />
      </View>
    </View>
    <AppText
      font="caption"
      color={secondary}
      numberOfLines={1}
      style={{ marginTop: -1 }}
    >
      {subtitle}
    </AppText>
  </Pressable>
);

const toolbarOptions = ({
  header,
  segment,
  onTitleMenu,
  onCollapse,
  onExpand,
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
