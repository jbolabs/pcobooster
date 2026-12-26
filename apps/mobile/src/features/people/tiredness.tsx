import {
  measureTiredness,
  TIREDNESS_LABELS,
  tirednessLevel,
} from "@pcobooster/planning-center-models/tiredness";
import type { TirednessDay } from "@pcobooster/planning-center-models/tiredness";
import { StyleSheet, View } from "react-native";

import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";
import { Spacing } from "../../design/metrics";

const styles = StyleSheet.create({
  score: { alignItems: "baseline", flexDirection: "row", gap: Spacing.xs },
});

/** How tired someone is today: "43 Busy". */
export const PersonTiredness = ({
  days,
}: {
  days: readonly TirednessDay[];
}) => {
  const score = measureTiredness(days);
  return (
    <View style={styles.score}>
      <AppText font="rowTitle" tabular weight="semibold">
        {score}
      </AppText>
      <AppText color={colors.inkSecondary} font="rowDetail">
        {TIREDNESS_LABELS[tirednessLevel(score)]}
      </AppText>
    </View>
  );
};
