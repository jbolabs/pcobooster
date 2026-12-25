import type { Musician } from "@pcobooster/planning-center-models/song-newcomers";

import { AppText } from "../../design/app-text";
import { colors } from "../../design/colors";

/** Who is new to a song, or to every song, with their parts on this plan. */
export const NewcomerNames = ({
  people,
  toEverySong = false,
}: {
  people: readonly Musician[];
  toEverySong?: boolean;
}) => (
  <>
    <AppText color={colors.inkSecondary} font="meta">
      {toEverySong
        ? "Not scheduled to play or sing any of their songs in a year"
        : "Not scheduled to play or sing it in a year"}
    </AppText>
    {people.map(({ personId, name, positions }) => (
      <AppText key={personId} font="rowDetail">
        {name}
        <AppText color={colors.inkSecondary} font="meta">
          {`  ${positions.join(", ")}`}
        </AppText>
      </AppText>
    ))}
  </>
);
