import { keyLabelOf } from "@pcobooster/planning-center-models/plan-overview";
import { normalizeSearchText } from "@pcobooster/planning-center-models/search-text";
import type { WrittenSong } from "@pcobooster/planning-center-models/song-list-text";
import type { SongCatalogEntry } from "@pcobooster/planning-center-models/types";
import { useState } from "react";

import { InlineRetry } from "@/components/inline-retry";
import { Button } from "@/components/ui/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import type { ListedSong } from "@/hooks/use-add-songs-to-set";
import { useComingKeys, useWrittenSongs } from "@/hooks/use-written-songs";
import type { ComingKey } from "@/hooks/use-written-songs";

/** The choice that leaves a line's song off the plan; song ids are numbers. */
const LEAVE_OUT = "";

const addLabel = (count: number) => {
  if (count === 0) {
    return "Add songs";
  }
  return count === 1 ? "Add 1 song" : `Add ${count} songs`;
};

const songLabel = ({ title, author }: SongCatalogEntry) =>
  author === "" ? title : `${title}, ${author}`;

const isSameTitle = (written: string, song: SongCatalogEntry) =>
  normalizeSearchText(written) === normalizeSearchText(song.title);

/** One written line, the song it means, and the key that song comes in. */
const PastedSong = ({
  line,
  isLookedUp,
  found,
  song,
  isPlanned,
  comingKey,
  onChoose,
}: {
  line: WrittenSong;
  isLookedUp: boolean;
  found: readonly SongCatalogEntry[];
  song: SongCatalogEntry | null;
  isPlanned: boolean;
  comingKey: ComingKey | undefined;
  onChoose: (songId: string) => void;
}) => {
  if (found.length === 0) {
    return (
      <li className="text-muted-foreground flex min-h-9 items-center justify-between gap-3 text-sm pointer-coarse:min-h-11">
        <span className="min-w-0 truncate pl-3">{line.text}</span>
        {isLookedUp ? <span className="shrink-0">Not found</span> : null}
      </li>
    );
  }
  const notes = [
    song !== null && isSameTitle(line.titles.at(-1) ?? "", song)
      ? null
      : `“${line.text}”`,
    isPlanned ? "Already on this plan" : null,
    song === null || comingKey?.isAsked !== false ? null : `Not in ${line.key}`,
  ].filter((note) => note !== null);
  return (
    <li className="flex flex-col gap-1">
      <div className="flex items-center gap-3">
        <NativeSelect
          aria-label={line.text}
          className="min-w-0 flex-1"
          value={song?.id ?? LEAVE_OUT}
          onChange={(event) => {
            onChoose(event.target.value);
          }}
        >
          {found.map((option) => (
            <NativeSelectOption key={option.id} value={option.id}>
              {songLabel(option)}
            </NativeSelectOption>
          ))}
          <NativeSelectOption value={LEAVE_OUT}>Leave out</NativeSelectOption>
        </NativeSelect>
        <span className="w-9 shrink-0 text-right text-sm tabular-nums">
          {song === null ? null : keyLabelOf(comingKey?.key ?? null)}
        </span>
      </div>
      {notes.length === 0 ? null : (
        <p className="text-muted-foreground truncate pl-3 text-xs">
          {notes.join(" · ")}
        </p>
      )}
    </li>
  );
};

const PastedSongsForm = ({
  written,
  serviceTypeId,
  planSongIds,
  onAdd,
  onClose,
}: {
  written: readonly WrittenSong[];
  serviceTypeId: string | null;
  planSongIds: ReadonlySet<string>;
  onAdd: (songs: readonly ListedSong[]) => void;
  onClose: () => void;
}) => {
  const { lines, loading, failure } = useWrittenSongs(written);
  /** By line; the others get their likeliest song. */
  const [choices, setChoices] = useState<ReadonlyMap<number, string>>(
    () => new Map()
  );
  const songs = lines.map(({ line, found, likeliest }, index) => {
    const chosenId = choices.get(index);
    const suggested =
      likeliest === null || planSongIds.has(likeliest.id) ? null : likeliest;
    return {
      song:
        chosenId === undefined
          ? suggested
          : (found.find(({ id }) => id === chosenId) ?? null),
      inKey: line.key,
    };
  });
  const comingKeys = useComingKeys(songs, serviceTypeId);
  const chosen = songs.flatMap(({ song, inKey }) =>
    song === null ? [] : [{ song, inKey }]
  );
  return (
    <form
      className="flex min-h-0 flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (chosen.length > 0 && !loading) {
          onAdd(chosen);
          onClose();
        }
      }}
    >
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle>Add songs</ResponsiveDialogTitle>
      </ResponsiveDialogHeader>
      <div className="flex min-h-0 flex-col overflow-y-auto overscroll-contain max-md:px-4">
        {failure === null ? null : (
          <InlineRetry label="Couldn’t look up every song." failure={failure} />
        )}
        <ul className="flex flex-col gap-3" aria-busy={loading}>
          {lines.map(({ id, line, isLookedUp, found, likeliest }, index) =>
            loading ? (
              <li key={id} className="flex h-9 items-center pl-3">
                <Skeleton variant="text" className="h-3.5 w-1/2" />
              </li>
            ) : (
              <PastedSong
                key={id}
                line={line}
                isLookedUp={isLookedUp}
                found={found}
                song={songs[index]?.song ?? null}
                isPlanned={planSongIds.has(
                  (songs[index]?.song ?? likeliest)?.id ?? ""
                )}
                comingKey={comingKeys[index]}
                onChoose={(songId) => {
                  setChoices(new Map(choices).set(index, songId));
                }}
              />
            )
          )}
        </ul>
      </div>
      <ResponsiveDialogFooter>
        <Button type="submit" disabled={loading || chosen.length === 0}>
          {addLabel(chosen.length)}
        </Button>
      </ResponsiveDialogFooter>
    </form>
  );
};

/** The songs in a pasted list, matched to the library, to add all at once in its order. */
export const PastedSongsDialog = ({
  songs,
  onClose,
  ...form
}: {
  /** Null while closed. */
  songs: readonly WrittenSong[] | null;
  serviceTypeId: string | null;
  planSongIds: ReadonlySet<string>;
  onAdd: (songs: readonly ListedSong[]) => void;
  onClose: () => void;
}) => (
  <ResponsiveDialog
    open={songs !== null}
    onOpenChange={(open) => {
      if (!open) {
        onClose();
      }
    }}
  >
    <ResponsiveDialogContent desktopClassName="sm:max-w-md">
      {songs === null ? null : (
        <PastedSongsForm {...form} written={songs} onClose={onClose} />
      )}
    </ResponsiveDialogContent>
  </ResponsiveDialog>
);
