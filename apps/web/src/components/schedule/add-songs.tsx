import type { SongCatalogEntry } from "@pcobooster/planning-center-models/types";
import { useState } from "react";
import type { ComponentProps } from "react";

import { AddSongPalette } from "@/components/schedule/add-song-palette";
import { AddSongDialog } from "@/components/songs/add-song-dialog";
import { useChordChartEditAccess } from "@/hooks/use-chord-chart-access";
import { useFeatureEnabled } from "@/hooks/use-feature-enabled";

/** Whether this person can add songs to the library, where the app has song pages. */
const useCanAddToLibrary = () => {
  const access = useChordChartEditAccess();
  return useFeatureEnabled("chordCharts") && access === "editor";
};

/** Choosing songs for a plan, with a way to add one the library doesn't have. */
export const AddSongs = ({
  open,
  onOpenChange,
  onChooseSong,
  ...paletteProps
}: Omit<ComponentProps<typeof AddSongPalette>, "onNewSong" | "onChooseSong"> & {
  /** `isNew` for a song the library just gained. */
  onChooseSong: (song: SongCatalogEntry, isNew: boolean) => void;
}) => {
  const canAddToLibrary = useCanAddToLibrary();
  // Kept after closing, so a form closed by accident still has what was typed.
  const [newTitle, setNewTitle] = useState("");
  const [addingNew, setAddingNew] = useState(false);
  return (
    <>
      <AddSongPalette
        {...paletteProps}
        open={open && !addingNew}
        onOpenChange={onOpenChange}
        onChooseSong={(song) => {
          onChooseSong(song, false);
        }}
        onNewSong={
          canAddToLibrary
            ? (title) => {
                setNewTitle(title);
                setAddingNew(true);
              }
            : null
        }
      />
      <AddSongDialog
        open={open && addingNew}
        onOpenChange={(nextOpen) => {
          setAddingNew(nextOpen);
          onOpenChange(nextOpen);
        }}
        initialTitle={newTitle}
        onChoose={(song) => {
          onChooseSong(song, true);
        }}
      />
    </>
  );
};
