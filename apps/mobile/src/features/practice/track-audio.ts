import { loopSeek } from "./loop";
import type { LoopMark } from "./loop";

/** The part of the system player that speed, seeking, and loops drive. */
export interface TrackAudio {
  currentTime: number;
  playbackRate: number;
  play: () => void;
}

/** Changes the speed; a paused recording takes it when it next plays. */
export const setTrackRate = (audio: TrackAudio, rate: number): void => {
  audio.playbackRate = rate;
};

export const seekTrack = (audio: TrackAudio, time: number): void => {
  audio.currentTime = time;
};

/** Turns playback around at the loop's end; call it with each time the player reports. */
export const keepInLoop = (
  audio: TrackAudio,
  loop: LoopMark,
  time: number
): void => {
  const start = loopSeek(loop, time);
  if (start !== null) {
    audio.currentTime = start;
  }
};

/** A loop that runs to the recording's last second starts over instead of stopping there. */
export const loopAfterEnd = (audio: TrackAudio, loop: LoopMark): void => {
  if (loop.kind === "looping") {
    audio.currentTime = loop.start;
    audio.play();
  }
};
