import {
  optionsInKey,
  songWritten,
} from "@pcobooster/planning-center-models/song-list-text";
import type { WrittenSong } from "@pcobooster/planning-center-models/song-list-text";
import type {
  KeyOption,
  SongCatalogEntry,
  SongOptionSet,
} from "@pcobooster/planning-center-models/types";
import { useQueries } from "@tanstack/react-query";

import { createSongOptionsQueryOptions } from "@/hooks/use-song-options";
import { createSongSearchQueryOptions } from "@/hooks/use-song-search";
import { isWaiting } from "@/lib/is-waiting";
import { loadFailureOf } from "@/lib/load-failure";
import { queryKeys } from "@/lib/query-keys";

/** Other songs a written title may mean; the likeliest come first. */
const CHOICES = 8;

/** The library's songs each written line may mean, and the likeliest, if one is likely. */
export const useWrittenSongs = (written: readonly WrittenSong[]) => {
  const searches = useQueries({
    queries: written.map(({ titles }) => ({
      queryKey: queryKeys.writtenSong(titles),
      queryFn: async (context) => {
        for (const title of titles) {
          const search = createSongSearchQueryOptions(title);
          // oxlint-disable-next-line no-await-in-loop, react-doctor/async-await-in-loop -- a shorter title is searched only when the longer one finds nothing
          const found = await search.queryFn(context);
          if (found.length > 0) {
            return { title, found };
          }
        }
        return { title: titles[0], found: [] };
      },
      staleTime: 60_000,
    })),
  });
  return {
    lines: written.map((line, index) => {
      const answer = searches[index]?.data;
      return {
        /** A list can name a song twice. */
        id: `${index}:${line.text}`,
        line,
        /** Its search answered, so having found nothing means the library lacks it. */
        isLookedUp: answer !== undefined,
        found: answer?.found.slice(0, CHOICES) ?? [],
        likeliest:
          answer === undefined ? null : songWritten(answer.title, answer.found),
      };
    }),
    loading: searches.some(isWaiting),
    failure: loadFailureOf(searches),
  };
};

/** The key a song will be added in, and whether that is the one asked for. */
export interface ComingKey {
  readonly key: KeyOption | null;
  readonly isAsked: boolean;
}

const comingKey = (options: SongOptionSet, asked: string | null): ComingKey => {
  const inKey = asked === null ? null : optionsInKey(options, asked);
  const { arrangements, suggestedArrangementId, suggestedKeyId } =
    inKey ?? options;
  return {
    key:
      arrangements
        .find(({ id }) => id === suggestedArrangementId)
        ?.keys.find(({ id }) => id === suggestedKeyId) ?? null,
    isAsked: asked === null || inKey !== null,
  };
};

/** The keys songs will be added in; undefined for one still loading. */
export const useComingKeys = (
  songs: readonly {
    readonly song: SongCatalogEntry | null;
    readonly inKey: string | null;
  }[],
  serviceTypeId: string | null
): readonly (ComingKey | undefined)[] =>
  useQueries({
    queries: songs.map(({ song }) => ({
      ...createSongOptionsQueryOptions(song?.id ?? null, serviceTypeId),
      enabled: song !== null && serviceTypeId !== null,
      // Another song's keys must not stand in while these load.
      placeholderData: undefined,
    })),
  }).map(({ data }, index) =>
    data === undefined || data === null
      ? undefined
      : comingKey(data, songs[index]?.inKey ?? null)
  );
