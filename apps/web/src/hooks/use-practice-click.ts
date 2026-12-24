import { clickTrack } from "@pcobooster/planning-center-models/click-track";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { useHotkey } from "@tanstack/react-hotkeys";

import { useClickTrack } from "@/hooks/use-click-track";
import { practiceBinding } from "@/lib/app-hotkeys";

export interface ClickControls {
  readonly bpm: number;
  readonly playing: boolean;
  readonly toggle: () => void;
}

/** One click for Practice and its stage view, so it plays on from one into the other. */
export const usePracticeClick = (
  item: PlanItem | null
): ClickControls | null => {
  const bpm = item?.arrangement?.bpm ?? null;
  const track = clickTrack(bpm, item?.arrangement?.meter);
  const { playing, toggle } = useClickTrack(track, item?.id ?? null);
  useHotkey(practiceBinding("practice.click"), toggle, {
    enabled: track !== null,
    ignoreInputs: true,
  });
  return bpm === null || track === null ? null : { bpm, playing, toggle };
};
