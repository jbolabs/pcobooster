import type {
  ChordChartArrangement,
  ChordChartSong,
  ChordChartSongOutput,
} from "@pcobooster/contracts/http/chord-charts";
import type { KeyOption } from "@pcobooster/planning-center-models/types";
import type { QueryClient } from "@tanstack/react-query";

import { queryKeys } from "@/lib/query-keys";
import { clearSavedSongLibrary } from "@/lib/song-library-cache";
import { clearCachedSongOptionsForSong } from "@/lib/song-options-cache";
import { savedSongs } from "@/lib/song-page-cache";
import { clearCachedSongSearch } from "@/lib/song-search-cache";

const replaceArrangement = (
  current: ChordChartSongOutput | undefined,
  arrangement: ChordChartArrangement
): ChordChartSongOutput | undefined => {
  if (current === undefined) {
    return current;
  }
  const exists = current.arrangements.some(
    (candidate) => candidate.id === arrangement.id
  );
  return {
    ...current,
    arrangements: exists
      ? current.arrangements.map((candidate) =>
          candidate.id === arrangement.id ? arrangement : candidate
        )
      : [...current.arrangements, arrangement],
  };
};

/**
 * Keeps the editor's copy of the song current after a write, and makes the plan builder read
 * the song's arrangements again, here and in this browser's saved copy.
 */
export const rememberWrittenArrangement = (
  queryClient: QueryClient,
  songId: string,
  arrangement: ChordChartArrangement
) => {
  const song = queryClient.setQueryData<ChordChartSongOutput>(
    queryKeys.chordChartSong(songId),
    (current) => replaceArrangement(current, arrangement)
  );
  if (song === undefined) {
    savedSongs.clear();
  } else {
    savedSongs.write(songId, song);
  }
  clearCachedSongOptionsForSong(songId);
  const [songOptionsScope] = queryKeys.songOptions(songId, null);
  void queryClient.invalidateQueries({ queryKey: [songOptionsScope, songId] });
  void queryClient.invalidateQueries({
    queryKey: [queryKeys.planFiles("", "")[0]],
  });
  void queryClient.invalidateQueries({
    queryKey: [queryKeys.planFileLink("", "", "", "pdf")[0]],
  });
  void queryClient.invalidateQueries({
    queryKey: queryKeys.songHistory(songId),
  });
  // Planning Center passes a new length, or an arrangement's first key, on to plans.
  void queryClient.invalidateQueries({
    queryKey: [queryKeys.planItems(null, null)[0]],
  });
};

/** The same after a key was added, whose files (its chart) Planning Center makes too. */
export const rememberWrittenKey = (
  queryClient: QueryClient,
  songId: string,
  arrangementId: string,
  key: KeyOption
) => {
  const arrangement = queryClient
    .getQueryData<ChordChartSongOutput>(queryKeys.chordChartSong(songId))
    ?.arrangements.find(({ id }) => id === arrangementId);
  if (arrangement !== undefined) {
    rememberWrittenArrangement(queryClient, songId, {
      ...arrangement,
      keys: arrangement.keys.some(({ id }) => id === key.id)
        ? arrangement.keys.map((other) => (other.id === key.id ? key : other))
        : [...arrangement.keys, key],
    });
  }
  // Its other keys, and the version a chart edit starts from, may have changed with it.
  void queryClient.invalidateQueries({
    queryKey: queryKeys.chordChartSong(songId),
  });
  void queryClient.invalidateQueries({
    queryKey: queryKeys.songAttachments(songId, arrangementId),
  });
};

/** Songs found by search may have changed. */
export const refreshSongSearches = (queryClient: QueryClient) => {
  clearCachedSongSearch();
  void queryClient.invalidateQueries({
    queryKey: [queryKeys.songSearch("")[0]],
  });
  void queryClient.invalidateQueries({
    queryKey: [queryKeys.writtenSong([])[0]],
  });
  void queryClient.invalidateQueries({ queryKey: queryKeys.songSuggestions() });
};

/** Refresh the library and picker even if the saved song's follow-up arrangement failed. */
export const settleSongCreation = (queryClient: QueryClient) => {
  clearSavedSongLibrary();
  void queryClient.invalidateQueries({ queryKey: queryKeys.songLibrary() });
  refreshSongSearches(queryClient);
};

/** Updates the song everywhere after its title or credits changed. */
export const rememberWrittenSong = (
  queryClient: QueryClient,
  song: ChordChartSong
) => {
  const written = queryClient.setQueryData<ChordChartSongOutput>(
    queryKeys.chordChartSong(song.id),
    (current) => (current === undefined ? current : { ...current, song })
  );
  if (written !== undefined) {
    savedSongs.write(song.id, written);
  }
  settleSongCreation(queryClient);
  void queryClient.invalidateQueries({
    queryKey: [queryKeys.planItems(null, null)[0]],
  });
};
