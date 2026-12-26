import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { View } from "react-native";

import { PillButton } from "../../../components/pill-button";
import { AppText } from "../../../design/app-text";
import { colors } from "../../../design/colors";
import { useOrgTimeZone } from "../../../lib/environment";
import type { LastSongNotes } from "./use-last-song-notes";

/** What the teams were told last time, to read and to use again as it is. */
export const LastNotes = ({
  last,
  onUse,
}: {
  last: LastSongNotes;
  onUse: () => void;
}) => {
  const day = formatCalendarDateLabel(
    last.sortDate,
    useOrgTimeZone(),
    "monthDay"
  );
  return (
    <View style={{ gap: 8 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <AppText font="meta" color={colors.inkSecondary}>
          {`Notes from ${day}`}
        </AppText>
        <PillButton
          title="Use"
          kind="secondary"
          size="small"
          accessibilityHint={`Puts the notes from ${day} on this plan`}
          testID="plan-item-last-notes"
          onPress={onUse}
        />
      </View>
      {last.notes.map((note) => (
        <AppText key={note.id} font="rowDetail">
          <AppText font="rowDetail" weight="medium">
            {note.category}
          </AppText>
          {` ${note.content}`}
        </AppText>
      ))}
    </View>
  );
};
