import { clickTrack } from "@pcobooster/planning-center-models/click-track";
import { Metronome } from "lucide-react";

import { Button } from "@/components/ui/button";
import { HoverLabel } from "@/components/ui/hover-card";
import { useClickTrack } from "@/hooks/use-click-track";

/** Plays a click at the song's tempo until pressed again. Nothing without a tempo. */
export const ClickButton = ({
  bpm,
  meter,
  size = "sm",
}: {
  bpm: number | null | undefined;
  meter: string | null | undefined;
  size?: "sm" | "default";
}) => {
  const track = clickTrack(bpm, meter);
  const { playing, toggle } = useClickTrack(track);
  if (track === null) {
    return null;
  }
  const label = playing ? "Stop click" : "Play click";
  return (
    <HoverLabel
      label={label}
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
