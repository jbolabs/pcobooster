import { StyleSheet, View } from "react-native";
import type { ColorValue } from "react-native";

import { colors } from "../design/colors";

interface HairlineProps {
  /** Leading inset, to align with row text. */
  readonly inset?: number;
  readonly color?: ColorValue;
  readonly axis?: "horizontal" | "vertical";
}

/** The one line between rows and sections, as light as the edge of the card around them. */
export const Hairline = ({
  inset = 0,
  color = colors.hairlineSubtle,
  axis = "horizontal",
}: HairlineProps) => (
  <View
    accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants"
    style={
      axis === "horizontal"
        ? {
            backgroundColor: color,
            height: StyleSheet.hairlineWidth,
            marginLeft: inset,
          }
        : {
            alignSelf: "stretch",
            backgroundColor: color,
            width: StyleSheet.hairlineWidth,
          }
    }
  />
);
