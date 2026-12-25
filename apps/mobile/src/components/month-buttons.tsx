import { StyleSheet, View } from "react-native";

import { Spacing } from "../design/metrics";
import { PillButton } from "./pill-button";

const styles = StyleSheet.create({
  buttons: { flexDirection: "row", gap: Spacing.xs },
});

/** The month arrows at the end of a calendar card's header. */
export const MonthButtons = ({
  onPrevious,
  onNext,
  isFirst = false,
  previousTestID,
  nextTestID,
}: {
  onPrevious: () => void;
  onNext: () => void;
  /** Nothing to show before this month. */
  isFirst?: boolean;
  previousTestID?: string;
  nextTestID: string;
}) => (
  <View style={styles.buttons}>
    <PillButton
      disabled={isFirst}
      iconOnly
      kind="outline"
      onPress={onPrevious}
      size="small"
      symbol="chevronLeft"
      testID={previousTestID}
      title="Previous month"
    />
    <PillButton
      iconOnly
      kind="outline"
      onPress={onNext}
      size="small"
      symbol="chevronRight"
      testID={nextTestID}
      title="Next month"
    />
  </View>
);
