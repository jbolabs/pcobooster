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
import { Spinner } from "@/components/ui/spinner";
import type { ListedSong } from "@/hooks/use-add-songs-to-set";
import { useCreateSongs } from "@/hooks/use-create-songs";
import { useComingKeys, useWrittenSongs } from "@/hooks/use-written-songs";
import type { ComingKey } from "@/hooks/use-written-songs";

/** The choice that leaves a line's song off the plan; song ids are numbers. */
const LEAVE_OUT = "";
/** Comes before the title of a song to add to the library. */
const NEW_SONG = "new:";

const newTitleOf = (choice: string | undefined): string | null =>
  choice?.startsWith(NEW_SONG) === true ? choice.slice(NEW_SONG.length) : null;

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

/** What the choice for a line doesn't say by itself. */
const notesOf = ({
  line,
  song,
  isWritten,
  isPlanned,
  isWithoutKey,
}: {
  line: WrittenSong;
  song: SongCatalogEntry | null;
  /** The choice already says what was written. */
  isWritten: boolean;
  isPlanned: boolean;
  /** The song lacks the key asked for. */
  isWithoutKey: boolean;
}): readonly string[] => {
  const isSaid =
    isWritten || (song !== null && isSameTitle(line.titles.at(-1) ?? "", song));
  return [
    isSaid ? null : `“${line.text}”`,
    isPlanned ? "Already on this plan" : null,
    isWithoutKey ? `Not in ${line.key}` : null,
  ].filter((note) => note !== null);
};

/** One written line, the song it means, and the key that song comes in. */
const PastedSong = ({
  line,
  isLookedUp,
  found,
  song,
  newTitles,
  newTitle,
  isPlanned,
  comingKey,
  disabled,
  onChoose,
}: {
  line: WrittenSong;
  isLookedUp: boolean;
  found: readonly SongCatalogEntry[];
  song: SongCatalogEntry | null;
  /** What it could be called as a new song in the library. */
  newTitles: readonly string[];
  newTitle: string | null;
  isPlanned: boolean;
  comingKey: ComingKey | undefined;
  disabled: boolean;
  onChoose: (choice: string) => void;
}) => {
  if (found.length === 0 && newTitles.length === 0) {
    return (
      <li className="text-muted-foreground flex min-h-9 items-center justify-between gap-3 text-sm pointer-coarse:min-h-11">
        <span className="min-w-0 truncate pl-3">{line.text}</span>
        {isLookedUp ? <span className="shrink-0">Not found</span> : null}
      </li>
    );
  }
  const notes = notesOf({
    line,
    song,
    isWritten: newTitle !== null || found.length === 0,
    isPlanned,
    // A new song has no keys yet.
    isWithoutKey:
      newTitle === null
        ? song !== null && comingKey?.isAsked === false
        : line.key !== null,
  });
  return (
    <li className="flex flex-col gap-1">
      <div className="flex items-center gap-3">
        <NativeSelect
          aria-label={line.text}
          className="min-w-0 flex-1"
          disabled={disabled}
          value={
            newTitle === null
              ? (song?.id ?? LEAVE_OUT)
              : `${NEW_SONG}${newTitle}`
          }
          onChange={(event) => {
            onChoose(event.target.value);
          }}
        >
          {found.map((option) => (
            <NativeSelectOption key={option.id} value={option.id}>
              {songLabel(option)}
            </NativeSelectOption>
          ))}
          {newTitles.map((title) => (
            <NativeSelectOption key={title} value={`${NEW_SONG}${title}`}>
              {`New song “${title}”`}
            </NativeSelectOption>
          ))}
          <NativeSelectOption value={LEAVE_OUT}>
            {found.length === 0 ? `${line.text}: not found` : "Leave out"}
          </NativeSelectOption>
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
  canAddToLibrary,
  isCreating,
  createSongs,
  onAdd,
  onClose,
}: {
  written: readonly WrittenSong[];
  serviceTypeId: string | null;
  planSongIds: ReadonlySet<string>;
  canAddToLibrary: boolean;
  isCreating: boolean;
  createSongs: ReturnType<typeof useCreateSongs>["createSongs"];
  onAdd: (songs: readonly ListedSong[]) => void;
  onClose: () => void;
}) => {
  const { lines, loading, failure } = useWrittenSongs(written);
  /** By line: a song's id, a new song or neither; the others get their likeliest song. */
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
      newTitle: newTitleOf(chosenId),
      inKey: line.key,
    };
  });
  const comingKeys = useComingKeys(songs, serviceTypeId);
  const chosen = songs.filter(
    ({ song, newTitle }) => song !== null || newTitle !== null
  );
  const addChosen = async () => {
    const created = await createSongs(
      chosen.flatMap(({ newTitle }) => (newTitle === null ? [] : [newTitle]))
    );
    const isMissing = (title: string | null) =>
      title !== null && !created.has(title);
    if (chosen.some(({ newTitle }) => isMissing(newTitle))) {
      // Back to what the library has: a failed answer can still have added the song.
      setChoices(
        new Map(
          [...choices].filter(([, choice]) => !isMissing(newTitleOf(choice)))
        )
      );
      return;
    }
    onAdd(
      chosen.flatMap(({ song, newTitle, inKey }) => {
        const added =
          newTitle === null ? song : (created.get(newTitle) ?? null);
        return added === null ? [] : [{ song: added, inKey }];
      })
    );
    onClose();
  };
  return (
    <form
      className="flex min-h-0 flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (chosen.length > 0 && !loading && !isCreating) {
          void addChosen();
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
                newTitles={canAddToLibrary && isLookedUp ? line.titles : []}
                newTitle={songs[index]?.newTitle ?? null}
                disabled={isCreating}
                isPlanned={
                  songs[index]?.newTitle === null &&
                  planSongIds.has((songs[index]?.song ?? likeliest)?.id ?? "")
                }
                comingKey={comingKeys[index]}
                onChoose={(choice) => {
                  setChoices(new Map(choices).set(index, choice));
                }}
              />
            )
          )}
        </ul>
      </div>
      <ResponsiveDialogFooter>
        <Button
          type="submit"
          disabled={loading || isCreating || chosen.length === 0}
        >
          {isCreating ? <Spinner aria-hidden /> : null}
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
  canAddToLibrary: boolean;
  onAdd: (songs: readonly ListedSong[]) => void;
  onClose: () => void;
}) => {
  const { createSongs, isCreating } = useCreateSongs();
  return (
    <ResponsiveDialog
      open={songs !== null}
      onOpenChange={(open) => {
        // Closing now would leave new songs in the library and off the plan.
        if (!open && !isCreating) {
          onClose();
        }
      }}
    >
      <ResponsiveDialogContent desktopClassName="sm:max-w-md">
        {songs === null ? null : (
          <PastedSongsForm
            {...form}
            isCreating={isCreating}
            createSongs={createSongs}
            written={songs}
            onClose={onClose}
          />
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};
