import type { SongLibrary } from "@pcobooster/contracts/http/songs";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { QueryClient, UseMutationOptions } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  dismissFailedSave,
  retryMutation,
  showFailedSave,
} from "@/lib/failed-save-toast";
import { queryKeys } from "@/lib/query-keys";
import { writeSavedSongLibrary } from "@/lib/song-library-cache";
import { refreshSongSearches } from "@/lib/song-query-state";
import { withSongHidden } from "@/lib/songs-index";
import { productClient } from "@/product-client";

interface HideSong {
  readonly songId: string;
  readonly title: string;
  readonly hidden: boolean;
}

/** Moves the song on screen and in the saved copy; reading the whole library again is slow. */
const showHidden = async (
  queryClient: QueryClient,
  { songId }: HideSong,
  hidden: boolean
): Promise<void> => {
  const queryKey = queryKeys.songLibrary();
  await queryClient.cancelQueries({ queryKey });
  const library = queryClient.setQueryData<SongLibrary>(queryKey, (current) =>
    current === undefined ? current : withSongHidden(current, songId, hidden)
  );
  if (library !== undefined) {
    writeSavedSongLibrary(library);
  }
};

const hideMutation = (
  queryClient: QueryClient
): UseMutationOptions<unknown, Error, HideSong> => ({
  scope: { id: "hide-song" },
  mutationFn: async ({ songId, hidden }) =>
    await productClient.run((api) =>
      api.chordCharts.updateSong({ params: { songId }, payload: { hidden } })
    ),
  onMutate: async (change) => {
    dismissFailedSave(`song-hidden-${change.songId}`);
    await showHidden(queryClient, change, change.hidden);
  },
  onSuccess: () => {
    refreshSongSearches(queryClient);
  },
  onError: async (error, change) => {
    toast.dismiss(`hide-song-${change.songId}`);
    await showHidden(queryClient, change, !change.hidden);
    showFailedSave({
      field: `song-hidden-${change.songId}`,
      name: change.title,
      error,
      onRetry: () => {
        void retryMutation(queryClient, hideMutation(queryClient), change);
      },
    });
  },
});

/** Hides a song from search and the library, or shows it again, with Undo. */
export const useHideSong = () => {
  const queryClient = useQueryClient();
  const { mutate } = useMutation(hideMutation(queryClient));
  return (change: HideSong) => {
    mutate(change);
    const message = change.hidden
      ? `Hid ${change.title}`
      : `${change.title} is back in the library`;
    toast(message, {
      id: `hide-song-${change.songId}`,
      action: {
        label: "Undo",
        onClick: () => {
          mutate({ ...change, hidden: !change.hidden });
        },
      },
    });
  };
};
