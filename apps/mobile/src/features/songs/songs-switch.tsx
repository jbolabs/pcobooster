import { Host, Picker, Text as SwiftText } from "@expo/ui/swift-ui";
import { controlSize, pickerStyle, tag } from "@expo/ui/swift-ui/modifiers";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import { playHaptic } from "../../design/haptics";
import { Spacing } from "../../design/metrics";
import { ROTATION_HREF, SETS_HREF } from "./reads";

type SongsView = "library" | "sets" | "rotation";

const LIBRARY_HREF = "/songs";
const views = [
  { view: "library", title: "Library" },
  { view: "sets", title: "Sets" },
  { view: "rotation", title: "Rotation" },
] as const satisfies readonly { view: SongsView; title: string }[];

const styles = StyleSheet.create({
  bar: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm },
});

/** The library, the sets, or how often songs were played: three views of the Songs tab. */
export const SongsSwitch = ({ view }: { view: SongsView }) => {
  const router = useRouter();
  const show = (next: SongsView) => {
    if (next === view) {
      return;
    }
    playHaptic("selection");
    if (next === "library") {
      router.dismissTo(LIBRARY_HREF);
      return;
    }
    const href = next === "sets" ? SETS_HREF : ROTATION_HREF;
    // The library stays under either, so a song opened there keeps its place.
    if (view === "library") {
      router.push(href);
    } else {
      router.replace(href);
    }
  };
  return (
    <View style={styles.bar} testID="songs-switch">
      <Host matchContents={{ vertical: true }} style={{ width: "100%" }}>
        <Picker
          modifiers={[pickerStyle("segmented"), controlSize("large")]}
          onSelectionChange={show}
          selection={view}
        >
          {views.map((option) => (
            <SwiftText key={option.view} modifiers={[tag(option.view)]}>
              {option.title}
            </SwiftText>
          ))}
        </Picker>
      </Host>
    </View>
  );
};
