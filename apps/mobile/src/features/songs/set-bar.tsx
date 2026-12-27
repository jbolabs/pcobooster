import { FloatingGlassBar } from "../../components/floating-glass-bar";
import { useAccessibilityTextSize } from "../../design/text-size";
import { displayKey } from "../../lib/song-keys";
import type { SetSong } from "./set-navigation";

/** Room under the chart so its last line scrolls clear of the bar. */
export const SET_BAR_HEIGHT = 80;
const TITLE_LIMIT = 24;

const shortTitle = (title: string): string =>
  title.length > TITLE_LIMIT
    ? `${title.slice(0, TITLE_LIMIT - 1).trimEnd()}…`
    : title;

const songLabel = (song: SetSong): string =>
  song.key === null
    ? shortTitle(song.title)
    : `${shortTitle(song.title)} · ${displayKey(song.key)}`;

/** The plan's previous and next songs, in reach of a thumb at the bottom of the chart. */
export const SetBar = ({
  neighbors: { previous, next },
  onOpen,
}: {
  neighbors: {
    readonly previous: SetSong | null;
    readonly next: SetSong | null;
  };
  onOpen: (song: SetSong) => void;
}) => {
  // A song's name is wider than the screen there, so the bar keeps its arrows only.
  const fitsTitle = !useAccessibilityTextSize();
  const actions = [
    ...(previous === null
      ? []
      : [
          {
            id: "previous",
            title: songLabel(previous),
            spokenTitle: `Previous song, ${previous.title}`,
            systemImage: "chevron.backward" as const,
            // The way back is named only at the end of the set, where there is no next song.
            showsTitle: fitsTitle && next === null,
            testID: "set-previous",
            onPress: () => {
              onOpen(previous);
            },
          },
        ]),
    ...(next === null
      ? []
      : [
          {
            id: "next",
            title: songLabel(next),
            spokenTitle: `Next song, ${next.title}`,
            systemImage: "chevron.forward" as const,
            showsTitle: fitsTitle,
            testID: "set-next",
            onPress: () => {
              onOpen(next);
            },
          },
        ]),
  ];
  return actions.length === 0 ? null : (
    <FloatingGlassBar actions={actions} alignment="trailing" />
  );
};
