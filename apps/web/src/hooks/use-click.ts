import { clickSamples } from "@pcobooster/planning-center-models/click";
import type { Click } from "@pcobooster/planning-center-models/click";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { useHotkey } from "@tanstack/react-hotkeys";
import { useEffect, useState } from "react";

import { useArrangementChart } from "@/hooks/use-arrangement-chart";
import { practiceBinding } from "@/lib/app-hotkeys";

const part = (
  context: AudioContext,
  click: Click,
  name: Parameters<typeof clickSamples>[1]
): AudioBufferSourceNode => {
  const samples = clickSamples(click, name, context.sampleRate);
  const buffer = context.createBuffer(1, samples.length, context.sampleRate);
  buffer.copyToChannel(samples, 0);
  const source = new AudioBufferSourceNode(context, { buffer });
  source.connect(context.destination);
  return source;
};

/** Plays the count-in, then the bar over and over; answers how to stop it. */
const playClick = (click: Click): (() => void) => {
  const context = new AudioContext();
  const countIn = part(context, click, "countIn");
  const bar = part(context, click, "bar");
  const start = context.currentTime + 0.05;
  countIn.start(start);
  bar.loop = true;
  bar.start(start + (countIn.buffer?.duration ?? 0));
  return () => {
    void context.close();
  };
};

export interface ClickControls {
  readonly click: Click;
  readonly playing: boolean;
  readonly toggle: () => void;
}

/** The click for the song on screen; moving to another song stops it. Null without a tempo. */
export const useClick = (item: PlanItem | null): ClickControls | null => {
  const { click } = useArrangementChart(item);
  const itemId = item?.id ?? null;
  const [playingId, setPlayingId] = useState<string | null>(null);
  const playing = playingId !== null && playingId === itemId && click !== null;
  useEffect(() => {
    const stop = playing ? playClick(click) : null;
    return () => {
      if (stop !== null) {
        stop();
        setPlayingId(null);
      }
    };
  }, [click, playing]);
  const toggle = () => {
    setPlayingId(playing ? null : itemId);
  };
  useHotkey(practiceBinding("practice.click"), toggle, {
    enabled: click !== null,
    ignoreInputs: true,
  });
  return click === null ? null : { click, playing, toggle };
};
