import type {
  ClickLevel,
  ClickTrack,
} from "@pcobooster/planning-center-models/click-track";
import { useCallback, useEffect, useRef, useState } from "react";

const SOUNDS: Record<ClickLevel, { pitch: number; volume: number }> = {
  bar: { pitch: 1600, volume: 0.6 },
  beat: { pitch: 1100, volume: 0.4 },
  between: { pitch: 1100, volume: 0.12 },
};
const CLICK_SECONDS = 0.04;
const LEAD_IN_SECONDS = 0.05;
/** Clicks are placed on the audio clock ahead of time, past a hidden tab's one-second timers. */
const AHEAD_SECONDS = 2.5;
const REFILL_MS = 500;

/** One click plays at a time, wherever it was started. */
let stopPlaying: (() => void) | null = null;

const playAt = (context: AudioContext, level: ClickLevel, time: number) => {
  const { pitch, volume } = SOUNDS[level];
  const tone = context.createOscillator();
  const gain = context.createGain();
  tone.frequency.value = pitch;
  gain.gain.setValueAtTime(volume, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + CLICK_SECONDS);
  tone.connect(gain).connect(context.destination);
  tone.start(time);
  tone.stop(time + CLICK_SECONDS);
};

const startClick = (track: ClickTrack): (() => void) => {
  const context = new AudioContext();
  const startedAt = context.currentTime + LEAD_IN_SECONDS;
  let count = 0;
  const refill = () => {
    let time = startedAt + count * track.secondsPerClick;
    while (time < context.currentTime + AHEAD_SECONDS) {
      playAt(context, track.bar[count % track.bar.length] ?? "beat", time);
      count += 1;
      time = startedAt + count * track.secondsPerClick;
    }
  };
  refill();
  const timer = window.setInterval(refill, REFILL_MS);
  return () => {
    window.clearInterval(timer);
    // Closing silences the clicks already placed.
    void context.close();
  };
};

/** A click at a song's tempo; it stops when its button leaves the screen. */
export const useClickTrack = (track: ClickTrack | null) => {
  const [playing, setPlaying] = useState(false);
  const stopOwn = useRef<(() => void) | null>(null);
  const stop = useCallback(() => {
    stopOwn.current?.();
  }, []);
  useEffect(() => stop, [stop]);
  const toggle = () => {
    if (stopOwn.current !== null) {
      stop();
      return;
    }
    if (track === null) {
      return;
    }
    stopPlaying?.();
    const silence = startClick(track);
    const stopThis = () => {
      silence();
      stopOwn.current = null;
      stopPlaying = null;
      setPlaying(false);
    };
    stopOwn.current = stopThis;
    stopPlaying = stopThis;
    setPlaying(true);
  };
  return { playing, toggle };
};
