import { clickTrack } from "@pcobooster/planning-center-models/click-track";
import { Metronome } from "@pcobooster/ui/icons";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { HoverLabel } from "@/components/ui/hover-card";
import { useClickTrack } from "@/hooks/use-click-track";
import type { ClickControls } from "@/hooks/use-practice-click";

type ClickButtonSize = "sm" | "default";

/** Counts in, then plays a click until pressed again. */
export const ClickToggle = ({
  controls: { bpm, playing, toggle },
  shortcut,
  size = "sm",
}: {
  controls: ClickControls;
  /** The key that does the same, where there is one. */
  shortcut?: ReactNode;
  size?: ClickButtonSize;
}) => {
  const label = playing ? "Stop click" : "Play click";
  return (
    <HoverLabel
      label={
        <span className="flex items-center gap-2">
          {label}
          {shortcut}
        </span>
      }
      side="bottom"
      trigger={
        <Button
          type="button"
          variant={playing ? "secondary" : "ghost"}
          size={size}
          aria-label={`${label} at ${String(bpm)} bpm`}
          aria-pressed={playing}
          onClick={toggle}
        />
      }
    >
      <Metronome />
      {playing ? "Stop" : "Click"}
    </HoverLabel>
  );
};

/** The click for one arrangement. Nothing without a tempo. */
export const ClickButton = ({
  arrangement: { id, bpm, meter },
  size,
}: {
  arrangement: {
    readonly id: string;
    readonly bpm: number | null;
    readonly meter: string | null;
  };
  size?: ClickButtonSize;
}) => {
  const track = clickTrack(bpm, meter);
  const { playing, toggle } = useClickTrack(track, id);
  return bpm === null || track === null ? null : (
    <ClickToggle controls={{ bpm, playing, toggle }} size={size} />
  );
};
