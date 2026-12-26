import { StyleSheet, View } from "react-native";

import { AppText } from "../design/app-text";
import { colors } from "../design/colors";

/** A header keeps its height, so its text grows only a little, as in iOS's own headers. */
const MAX_SCALE = 1.2;
/** Leaves room for Back and the buttons on the narrowest iPhone. */
const MAX_WIDTH = 200;

const styles = StyleSheet.create({
  title: { alignItems: "center", maxWidth: MAX_WIDTH },
});

/** A header title with what the page shows under it, for a screen's `headerTitle`. */
export const PageTitle = ({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) => (
  <View
    accessibilityLabel={`${title}, ${subtitle}`}
    accessibilityRole="header"
    accessible
    style={styles.title}
  >
    <AppText
      font="subheadline"
      maxFontSizeMultiplier={MAX_SCALE}
      numberOfLines={1}
      weight="semibold"
    >
      {title}
    </AppText>
    <AppText
      color={colors.inkSecondary}
      font="caption"
      maxFontSizeMultiplier={MAX_SCALE}
      numberOfLines={1}
    >
      {subtitle}
    </AppText>
  </View>
);
