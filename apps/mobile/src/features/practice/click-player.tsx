import { clickTrack } from "@pcobooster/planning-center-models/click-track";
import type { ClickTrack } from "@pcobooster/planning-center-models/click-track";
import { Directory, File, Paths } from "expo-file-system";
import { useVideoPlayer } from "expo-video";
import { useCallback, useEffect, useMemo, useState } from "react";

import { useFeatures } from "../../app-shell/features";
import { useReadVisibility } from "../../app-shell/visible-queries";
import { playHaptic } from "../../design/haptics";
import type { ChordChartArrangement } from "../songs/detail";
import { applyPlaybackPolicy } from "../songs/preview-lifecycle";
import { clickFile } from "./click-file";

/** Writes the click where the system player can open it, in place of the last one. */
const writeClick = (click: ClickTrack): string => {
  const folder = new Directory(Paths.cache, "practice-click");
  if (folder.exists) {
    folder.delete();
  }
  folder.create({ intermediates: true });
  const file = new File(
    folder,
    `${click.secondsPerClick}-${click.bar.length}.wav`
  );
  file.create();
  file.writeSync(clickFile(click));
  return file.uri;
};

/** Sounds while mounted; leaving the screen ends it, like a recording. */
export const ClickPlayer = ({
  click,
  onEnd,
}: {
  click: ClickTrack;
  onEnd: () => void;
}) => {
  const visible = useReadVisibility();
  const uri = useMemo(() => writeClick(click), [click]);
  const player = useVideoPlayer(uri, (instance) => {
    // After ten minutes it starts over, count-in and all.
    instance.loop = true;
    instance.play();
  });
  useEffect(() => {
    applyPlaybackPolicy(player, visible);
    if (!visible) {
      onEnd();
    }
  }, [onEnd, player, visible]);
  return null;
};

export interface ClickControls {
  /** The click sounding now; null when it is off. */
  readonly playing: ClickTrack | null;
  readonly stop: () => void;
  /** The chart's header button. */
  readonly headerItems: readonly ReturnType<typeof clickButton>[];
}

const clickButton = (bpm: number, playing: boolean, onPress: () => void) => ({
  type: "button" as const,
  label: "Click",
  icon: { type: "sfSymbol" as const, name: "metronome" as const },
  accessibilityLabel: `Click at ${bpm} beats per minute`,
  accessibilityHint: playing ? "Stops the click" : "Counts in, then clicks",
  variant: playing ? ("prominent" as const) : ("plain" as const),
  onPress,
});

/** The click for the arrangement on screen; it belongs to one arrangement, so a new one is off. */
export const useClick = (
  arrangement: ChordChartArrangement | undefined
): ClickControls => {
  const { practice } = useFeatures();
  const [playingId, setPlayingId] = useState<string | null>(null);
  const stop = useCallback(() => {
    setPlayingId(null);
  }, []);
  if (playingId !== null && playingId !== arrangement?.id) {
    // Another song ends it, so coming back to this one doesn't start it again.
    setPlayingId(null);
  }
  const bpm = arrangement?.bpm ?? null;
  const meter = arrangement?.meter ?? null;
  // One object for each tempo: the player starts over when its click changes.
  const click = useMemo(
    () => (practice ? clickTrack(bpm, meter) : null),
    [bpm, meter, practice]
  );
  if (click === null || bpm === null || arrangement === undefined) {
    return { playing: null, stop, headerItems: [] };
  }
  const playing = playingId === arrangement.id;
  return {
    playing: playing ? click : null,
    stop,
    headerItems: [
      clickButton(bpm, playing, () => {
        playHaptic("selection");
        setPlayingId(playing ? null : arrangement.id);
      }),
    ],
  };
};
