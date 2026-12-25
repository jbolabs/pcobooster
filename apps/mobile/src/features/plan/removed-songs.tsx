import { removedSongsNote } from "@pcobooster/planning-center-models/seen-songs";
import type { RemovedSong } from "@pcobooster/planning-center-models/seen-songs";
import type { StyleProp, TextStyle } from "react-native";

import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";

/** "Grace was removed", under a list of songs. Absent when none were since the last look. */
export const RemovedSongs = ({
  songs,
  style,
}: {
  songs: readonly RemovedSong[];
  style?: StyleProp<TextStyle>;
}) => {
  const note = removedSongsNote(songs);
  return note === null ? null : (
    <AppText color={colors.statusPendingText} font="meta" style={style}>
      {note}
    </AppText>
  );
};
