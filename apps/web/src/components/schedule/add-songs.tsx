import type { WrittenSong } from "@pcobooster/planning-center-models/song-list-text";
import type { SongCatalogEntry } from "@pcobooster/planning-center-models/types";
import { useState } from "react";
import type { ComponentProps } from "react";

import { AddSongPalette } from "@/components/schedule/add-song-palette";
import { PastedSongsDialog } from "@/components/schedule/pasted-songs-dialog";
import { AddSongDialog } from "@/components/songs/add-song-dialog";
import type { ListedSong } from "@/hooks/use-add-songs-to-set";
import { useCanAddToLibrary } from "@/hooks/use-chord-chart-access";

/** Choosing songs for a plan, with a way to add one the library doesn't have. */
export const AddSongs = ({
  open,
  onOpenChange,
  onChooseSong,
  onAddList,
  ...paletteProps
}: Omit<
  ComponentProps<typeof AddSongPalette>,
  "onNewSong" | "onChooseSong" | "onPasteList"
> & {
  /** Adds songs from a pasted list, in its order. */
  onAddList: (songs: readonly ListedSong[]) => void;
  /** `isNew` for a song the library just gained. */
  onChooseSong: (song: SongCatalogEntry, isNew: boolean) => void;
}) => {
  const canAddToLibrary = useCanAddToLibrary();
  // Kept after closing, so a form closed by accident still has what was typed.
  const [newTitle, setNewTitle] = useState("");
  const [addingNew, setAddingNew] = useState(false);
  const [pasted, setPasted] = useState<readonly WrittenSong[] | null>(null);
  return (
    <>
      <AddSongPalette
        {...paletteProps}
        open={open && !addingNew && pasted === null}
        onOpenChange={onOpenChange}
        onChooseSong={(song) => {
          onChooseSong(song, false);
        }}
        onPasteList={setPasted}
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
      <PastedSongsDialog
        songs={open ? pasted : null}
        serviceTypeId={paletteProps.serviceTypeId}
        planSongIds={paletteProps.planSongIds}
        canAddToLibrary={canAddToLibrary}
        onAdd={onAddList}
        onClose={() => {
          setPasted(null);
          onOpenChange(false);
        }}
      />
    </>
  );
};
