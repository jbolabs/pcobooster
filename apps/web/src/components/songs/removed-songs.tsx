import { removedSongsNote } from "@pcobooster/planning-center-models/seen-songs";
import type { RemovedSong } from "@pcobooster/planning-center-models/seen-songs";

import { cn } from "@/lib/utils";

/** "Grace was removed", under a list of songs. Absent when none were since the last look. */
export const RemovedSongs = ({
  songs,
  className,
}: {
  songs: readonly RemovedSong[];
  className?: string;
}) => {
  const note = removedSongsNote(songs);
  return note === null ? null : (
    <p className={cn("text-status-scheduled text-xs", className)}>{note}</p>
  );
};
