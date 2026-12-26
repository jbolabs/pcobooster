import type { SongCatalogEntry } from "@pcobooster/planning-center-models/types";
import { useState } from "react";
import { toast } from "sonner";

import { newLibrarySong, useCreateSong } from "@/hooks/use-chord-chart-song";

/** Adds songs to the library by title, never the same title twice. */
export const useCreateSongs = () => {
  const { mutateAsync } = useCreateSong();
  const [created, setCreated] = useState<ReadonlyMap<string, SongCatalogEntry>>(
    () => new Map()
  );
  const [isCreating, setIsCreating] = useState(false);

  /** The songs by title; a title missing from the answer couldn't be added. */
  const createSongs = async (
    titles: readonly string[]
  ): Promise<ReadonlyMap<string, SongCatalogEntry>> => {
    const songs = new Map(created);
    setIsCreating(true);
    for (const title of titles) {
      if (songs.has(title)) {
        continue;
      }
      try {
        // oxlint-disable-next-line no-await-in-loop, react-doctor/async-await-in-loop -- one write at a time stays inside Planning Center's rate limit
        const { song } = await mutateAsync({
          title,
          author: "",
          copyright: "",
        });
        songs.set(title, newLibrarySong(song));
      } catch {
        // Of several songs, which one is missing matters more than why.
        toast.error(`Couldn’t add “${title}” to your library.`);
      }
    }
    setCreated(songs);
    setIsCreating(false);
    return songs;
  };

  return { createSongs, isCreating };
};
