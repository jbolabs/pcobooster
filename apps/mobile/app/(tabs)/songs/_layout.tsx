import { Stack } from "expo-router";

import { TabStack } from "../../../src/app-shell/tab-stack";
import { songsViewOptions } from "../../../src/features/songs/songs-view-options";

const SongsLayout = () => (
  <TabStack title="Songs">
    <Stack.Screen name="sets" options={songsViewOptions} />
    <Stack.Screen name="rotation" options={songsViewOptions} />
  </TabStack>
);

export default SongsLayout;
