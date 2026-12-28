import { resolvePositionIconId } from "@pcobooster/planning-center-models/position-icon";
import type { PositionIconId } from "@pcobooster/planning-center-models/position-icon";
import {
  Camera,
  Drum,
  Guitar,
  Live,
  MicVocal,
  Music,
  MusicNote,
  PianoKeys,
  Speaker,
  Users,
  Video,
} from "@pcobooster/ui/icons";
import type { Icon } from "@pcobooster/ui/icons";

import { cn } from "@/lib/utils";

const POSITION_ICONS = {
  camera: Camera,
  "camera-video": Video,
  drum: Drum,
  guitar: Guitar,
  livestream: Live,
  "mic-vocal": MicVocal,
  sound: Speaker,
  music: Music,
  "music-note": MusicNote,
  people: Users,
  piano: PianoKeys,
} satisfies Record<PositionIconId, Icon>;

export const PositionPickerIcon = ({
  positionName,
  teamName,
  className,
}: {
  positionName: string;
  teamName: string;
  className?: string;
}) => {
  const PositionIcon =
    POSITION_ICONS[resolvePositionIconId(positionName, teamName)];

  return (
    <PositionIcon
      className={cn(
        "text-muted-foreground size-4 shrink-0 opacity-80",
        className
      )}
    />
  );
};

export const TeamPickerIcon = ({
  teamName,
  className,
}: {
  teamName: string;
  className?: string;
}) => (
  <PositionPickerIcon
    positionName={teamName}
    teamName={teamName}
    className={className}
  />
);
