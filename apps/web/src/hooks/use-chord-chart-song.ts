import { failureMessage } from "@pcobooster/client/product-client";
import { callForQuery } from "@pcobooster/client/query";
import { Conflict } from "@pcobooster/contracts/faults/conflict";
import { Forbidden } from "@pcobooster/contracts/faults/forbidden";
import { NotFound } from "@pcobooster/contracts/faults/not-found";
import type {
  ArrangementDetailsInput,
  ChordChartSong,
  ChordChartArrangement,
  ChordChartCreateInput,
  ChordChartPdf,
  ChordChartSongCreateInput,
  ChordChartSongOutput,
  ChordChartUpdateInput,
  LyricsSearchResult,
  SongDetailsInput,
} from "@pcobooster/contracts/http/chord-charts";
import type { SongLibrary } from "@pcobooster/contracts/http/songs";
import type {
  KeyOption,
  SongCatalogEntry,
} from "@pcobooster/planning-center-models/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  QueryClient,
  QueryFunctionContext,
  UseMutationOptions,
} from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { toast } from "sonner";

import { useQueryCacheValue } from "@/hooks/use-query-cache-value";
import { useSavedPlaceholder } from "@/hooks/use-saved-placeholder";
import {
  dismissFailedSave,
  retryMutation,
  showFailedSave,
} from "@/lib/failed-save-toast";
import { queryKeys } from "@/lib/query-keys";
import { savedSongs } from "@/lib/song-page-cache";
import {
  rememberWrittenKey,
  rememberWrittenArrangement,
  rememberWrittenSong,
  settleSongCreation,
} from "@/lib/song-query-state";
import { productClient } from "@/product-client";

export const createChordChartSongQueryOptions = (songId: string) => ({
  queryKey: queryKeys.chordChartSong(songId),
  queryFn: async (context: QueryFunctionContext) => {
    const song = await callForQuery(context, productClient, (api) =>
      api.chordCharts.song({ params: { songId } })
    );
    savedSongs.write(songId, song);
    return song;
  },
  staleTime: 30 * 1000,
});

/** The song as Planning Center has it now, for the chart editor. */
export const useChordChartSong = (songId: string) =>
  useQuery<ChordChartSongOutput>(createChordChartSongQueryOptions(songId));

/**
 * The song for screens that only show it: the copy this browser saved last (`isPlaceholderData`)
 * until the current one arrives. Null reads nothing.
 */
export const useShownSong = (songId: string | null) =>
  useQuery<ChordChartSongOutput>({
    ...createChordChartSongQueryOptions(songId ?? ""),
    enabled: songId !== null,
    placeholderData: useSavedPlaceholder(savedSongs, songId),
  });

const readCachedSongTitle = (
  queryClient: QueryClient,
  songId: string
): string | null =>
  queryClient.getQueryData<ChordChartSongOutput>(
    queryKeys.chordChartSong(songId)
  )?.song.title ??
  queryClient
    .getQueryData<SongLibrary>(queryKeys.songLibrary())
    ?.songs.find((song) => song.id === songId)?.title ??
  null;

/** A song's title for breadcrumbs, once the song or the library has it. */
export const useSongTitle = (songId: string | null): string | null => {
  const read = useCallback(
    (queryClient: QueryClient) =>
      songId === null ? null : readCachedSongTitle(queryClient, songId),
    [songId]
  );
  return useQueryCacheValue(read);
};

/** A copy of the song read this recently when an arrangement opens counts as read on opening. */
const READ_ON_OPEN_MS = 5000;

const currentTime = () => Date.now();

/**
 * Whether Planning Center's copy of the song is current enough to start editing from: read
 * moments before this arrangement opened (as when the page just loaded it), or since. An older
 * copy, even one fresh enough to show, is read again first.
 */
export const useChordChartSongReadOnOpen = (songId: string): boolean => {
  const openedAt = useMemo(() => currentTime(), []);
  const song = useQuery<ChordChartSongOutput>({
    ...createChordChartSongQueryOptions(songId),
    refetchOnMount: (query) =>
      openedAt - query.state.dataUpdatedAt > READ_ON_OPEN_MS ? "always" : false,
  });
  return (
    song.isFetchedAfterMount || openedAt - song.dataUpdatedAt <= READ_ON_OPEN_MS
  );
};

/** Services' current copy of one arrangement, read past any cached one. */
export const fetchLatestChordChartArrangement = async (
  queryClient: QueryClient,
  songId: string,
  arrangementId: string
): Promise<ChordChartArrangement | null> => {
  const song = await queryClient.query({
    ...createChordChartSongQueryOptions(songId),
    staleTime: 0,
  });
  return (
    song.arrangements.find((candidate) => candidate.id === arrangementId) ??
    null
  );
};

export const isChordChartConflict = (error: Error): boolean =>
  error instanceof Conflict;

export type ChordChartLoadFailure = "not-found" | "no-access" | "failed";

/** Why a song didn't load, so the page can say what would help. */
export const chordChartLoadFailure = (error: Error): ChordChartLoadFailure => {
  if (error instanceof NotFound) {
    return "not-found";
  }
  if (error instanceof Forbidden) {
    return "no-access";
  }
  return "failed";
};

export const useSaveChordChart = (songId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: ChordChartUpdateInput) =>
      await productClient.run((api) =>
        api.chordCharts.update({ params: input, payload: input })
      ),
    onSuccess: (arrangement) => {
      rememberWrittenArrangement(queryClient, songId, arrangement);
    },
  });
};

type ArrangementDetails = Pick<
  ArrangementDetailsInput,
  "bpm" | "length" | "meter" | "name" | "notes" | "sequence"
>;

interface UnsavedDetails {
  readonly arrangementId: string;
  readonly change: ArrangementDetails;
}

const DETAIL_NAMES = {
  name: "name",
  bpm: "tempo",
  meter: "meter",
  length: "length",
  notes: "notes",
  sequence: "sequence",
};

const detailName = (change: ArrangementDetails): string =>
  Object.entries(DETAIL_NAMES).find(([detail]) => detail in change)?.[1] ??
  "change";

const arrangementDetailsMutation = (
  queryClient: QueryClient,
  songId: string,
  arrangementId: string,
  setUnsaved: Dispatch<SetStateAction<readonly UnsavedDetails[]>>
): UseMutationOptions<ChordChartArrangement, Error, ArrangementDetails> => {
  const fieldOf = (change: ArrangementDetails) =>
    `arrangement-${arrangementId}-${detailName(change)}`;
  return {
    // A save on its way keeps its own arrangement when another one is picked.
    mutationKey: ["arrangement-details", arrangementId],
    scope: { id: `arrangement-details-${arrangementId}` },
    mutationFn: async (change) =>
      await productClient.run((api) =>
        api.chordCharts.updateDetails({
          params: { songId, arrangementId },
          payload: change,
        })
      ),
    onMutate: (change) => {
      dismissFailedSave(fieldOf(change));
      setUnsaved((current) => [...current, { arrangementId, change }]);
    },
    onSuccess: (saved) => {
      rememberWrittenArrangement(queryClient, songId, saved);
    },
    onError: (error, change) => {
      showFailedSave({
        field: fieldOf(change),
        name: `the ${detailName(change)}`,
        error,
        onRetry: () => {
          void retryMutation(
            queryClient,
            arrangementDetailsMutation(
              queryClient,
              songId,
              arrangementId,
              setUnsaved
            ),
            change
          );
        },
      });
    },
    onSettled: (_saved, _error, change) => {
      setUnsaved((current) =>
        current.filter((other) => other.change !== change)
      );
    },
  };
};

/** Saves an arrangement's name, tempo, meter, length or notes, shown at once and in turn. */
export const useSaveArrangementDetails = (
  songId: string,
  arrangement: ChordChartArrangement
) => {
  const queryClient = useQueryClient();
  const [unsaved, setUnsaved] = useState<readonly UnsavedDetails[]>([]);
  const { mutate } = useMutation(
    arrangementDetailsMutation(queryClient, songId, arrangement.id, setUnsaved)
  );
  const shown = { ...arrangement };
  for (const { arrangementId, change } of unsaved) {
    if (arrangementId === arrangement.id) {
      Object.assign(shown, change);
    }
  }
  return { shown, save: mutate };
};

type SongDetails = Omit<SongDetailsInput, "songId">;

const songDetailsMutation = (
  queryClient: QueryClient,
  songId: string,
  setUnsaved: Dispatch<SetStateAction<readonly SongDetails[]>>
): UseMutationOptions<ChordChartSong, Error, SongDetails> => {
  const field = `song-${songId}`;
  return {
    scope: { id: `song-details-${songId}` },
    mutationFn: async (change) =>
      await productClient.run((api) =>
        api.chordCharts.updateSong({ params: { songId }, payload: change })
      ),
    onMutate: (change) => {
      dismissFailedSave(field);
      setUnsaved((current) => [...current, change]);
    },
    onSuccess: (saved) => {
      rememberWrittenSong(queryClient, saved);
    },
    onError: (error, change) => {
      showFailedSave({
        field,
        name: "the song",
        error,
        onRetry: () => {
          void retryMutation(
            queryClient,
            songDetailsMutation(queryClient, songId, setUnsaved),
            change
          );
        },
      });
    },
    onSettled: (_saved, _error, change) => {
      setUnsaved((current) => current.filter((other) => other !== change));
    },
  };
};

/** Saves a song's title and credits, shown at once and in turn. */
export const useSaveSongDetails = (songId: string) => {
  const queryClient = useQueryClient();
  const [unsaved, setUnsaved] = useState<readonly SongDetails[]>([]);
  const { mutate } = useMutation(
    songDetailsMutation(queryClient, songId, setUnsaved)
  );
  /** The song with what isn't saved yet. */
  const shown = (song: ChordChartSong): ChordChartSong => {
    const current = { ...song };
    for (const change of unsaved) {
      Object.assign(current, change);
    }
    return current;
  };
  return { shown, save: mutate };
};

export const useAddArrangementKey = (songId: string, arrangementId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (startingKey: string) =>
      await productClient.run((api) =>
        api.chordCharts.addKey({
          params: { songId, arrangementId },
          payload: { startingKey },
        })
      ),
    onSuccess: (key) => {
      rememberWrittenKey(queryClient, songId, arrangementId, key);
    },
    onError: (error) => {
      toast.error(failureMessage(error, "Couldn’t add the key."));
    },
  });
};

interface KeyName {
  readonly keyId: string;
  readonly name: string;
}

const keyNameMutation = (
  queryClient: QueryClient,
  songId: string,
  arrangementId: string
): UseMutationOptions<KeyOption, Error, KeyName> => ({
  mutationKey: ["arrangement-key-name", arrangementId],
  scope: { id: `arrangement-details-${arrangementId}` },
  mutationFn: async ({ keyId, name }) =>
    await productClient.run((api) =>
      api.chordCharts.renameKey({
        params: { songId, arrangementId, keyId },
        payload: { name },
      })
    ),
  onMutate: ({ keyId }) => {
    dismissFailedSave(`key-name-${keyId}`);
  },
  onSuccess: (key) => {
    rememberWrittenKey(queryClient, songId, arrangementId, key);
  },
  onError: (error, change) => {
    showFailedSave({
      field: `key-name-${change.keyId}`,
      name: "the key’s name",
      error,
      onRetry: () => {
        void retryMutation(
          queryClient,
          keyNameMutation(queryClient, songId, arrangementId),
          change
        );
      },
    });
  },
});

/** Names an arrangement's key; `saving` is the change on its way. */
export const useRenameKey = (songId: string, arrangementId: string) => {
  const queryClient = useQueryClient();
  const { mutate, isPending, variables } = useMutation(
    keyNameMutation(queryClient, songId, arrangementId)
  );
  return { rename: mutate, saving: isPending ? variables : null };
};

export const useCreateChordChart = (songId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: ChordChartCreateInput) =>
      await productClient.run((api) =>
        api.chordCharts.create({ params: input, payload: input })
      ),
    onSuccess: (arrangement) => {
      rememberWrittenArrangement(queryClient, songId, arrangement);
    },
  });
};

/**
 * Lyrics searches reach an outside service, so one runs only for a submitted query (an empty
 * one runs nothing) and its answer stays cached.
 */
export const useLyricsSearch = (query: string) =>
  useQuery<LyricsSearchResult[]>({
    queryKey: queryKeys.lyricsSearch(query),
    queryFn: async (context: QueryFunctionContext) =>
      await callForQuery(context, productClient, (api) =>
        api.chordCharts.lyricsSearch({ query: { query } })
      ),
    enabled: query.length >= 2,
    staleTime: 60 * 60 * 1000,
    retry: false,
  });

/** A song the library just gained, as search would list it. */
export const newLibrarySong = ({
  id,
  title,
  author,
}: ChordChartSong): SongCatalogEntry => ({
  id,
  title,
  author,
  themes: "",
  hidden: false,
  lastScheduledAt: null,
});

/** Adds a song to Planning Center and primes the editor with it. */
export const useCreateSong = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: ChordChartSongCreateInput) =>
      await productClient.run((api) =>
        api.chordCharts.createSong({ payload: input })
      ),
    onSuccess: (created) => {
      queryClient.setQueryData(
        queryKeys.chordChartSong(created.song.id),
        created
      );
    },
    onSettled: () => {
      settleSongCreation(queryClient);
    },
  });
};

export interface ChordChartPdfTarget {
  readonly songId: string;
  readonly arrangementId: string;
  /** An arrangement key's chord chart, or null for the lyrics sheet. */
  readonly keyId: string | null;
  /** The saved version to render; Services renders only what is saved. */
  readonly updatedAt: string | null;
}

export const createChordChartPdfQueryOptions = (
  target: ChordChartPdfTarget
) => ({
  queryKey: queryKeys.chordChartPdf(
    target.arrangementId,
    target.keyId,
    target.updatedAt
  ),
  queryFn: async (context: QueryFunctionContext) =>
    await callForQuery(context, productClient, (api) =>
      api.chordCharts.pdf({
        params: {
          songId: target.songId,
          arrangementId: target.arrangementId,
        },
        query: { keyId: target.keyId ?? undefined },
      })
    ),
  staleTime: Number.POSITIVE_INFINITY,
  retry: false,
});

/** Planning Center's own PDF of the saved chart; a save changes the key and renders again. */
export const useChordChartPdf = (
  target: ChordChartPdfTarget,
  { enabled = true }: { readonly enabled?: boolean } = {}
) =>
  useQuery<ChordChartPdf>({
    ...createChordChartPdfQueryOptions(target),
    enabled,
    // The last render stays up while the next save renders.
    placeholderData: (previous) => previous,
  });
