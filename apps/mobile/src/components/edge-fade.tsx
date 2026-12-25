import { StyleSheet, View } from "react-native";

import { resolvedTokenColor, useColorVariant } from "../design/colors";

const HEIGHT = 20;

const styles = StyleSheet.create({
  fade: {
    height: HEIGHT,
    left: 0,
    pointerEvents: "none",
    position: "absolute",
    right: 0,
  },
  above: { top: -HEIGHT },
  below: { bottom: -HEIGHT },
});

/**
 * Fades scrolling content into the canvas just above or below its parent, a pinned bar, instead
 * of cutting it off in a line.
 */
export const EdgeFade = ({ edge }: { edge: "above" | "below" }) => {
  const variant = useColorVariant();
  const toBar = edge === "above" ? "to bottom" : "to top";
  return (
    <View
      style={[
        styles.fade,
        styles[edge],
        {
          experimental_backgroundImage: `linear-gradient(${toBar}, ${resolvedTokenColor("surfaceCanvas", variant, 0)}, ${resolvedTokenColor("surfaceCanvas", variant)})`,
        },
      ]}
    />
  );
};
