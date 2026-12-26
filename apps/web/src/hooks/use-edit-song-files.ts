import { failureMessage } from "@pcobooster/client/product-client";
import {
  MAX_SONG_FILE_BYTES,
  MAX_SONG_FILE_MB,
} from "@pcobooster/contracts/http/songs";
import type { songAttachmentsSchema } from "@pcobooster/contracts/http/songs";
import { unusedFileName } from "@pcobooster/planning-center-models/song-detail";
import {
  useMutation,
  useMutationState,
  useQueryClient,
} from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import type { SongAttachment } from "@/hooks/use-song-attachments";
import { queryKeys } from "@/lib/query-keys";
import { holdWithUndo } from "@/lib/schedule/hold-with-undo";
import { savedSongFiles, songFilesId } from "@/lib/song-page-cache";
import { productClient } from "@/product-client";

type SongAttachments = typeof songAttachmentsSchema.Type;

/** A file being added, before Planning Center has given it an id. */
export class AddingFile {
  readonly id = crypto.randomUUID();
  readonly name: string;
  /** The key it is for; null for every key. */
  readonly keyId: string | null;
  readonly file: File;

  constructor(file: File, name: string, keyId: string | null) {
    this.file = file;
    this.name = name;
    this.keyId = keyId;
  }
}

/** Changes the song's files on screen and in this browser's saved copy. */
const changeSongFiles = async (
  queryClient: QueryClient,
  songId: string,
  arrangementId: string,
  change: (files: readonly SongAttachment[]) => SongAttachment[]
): Promise<void> => {
  const queryKey = queryKeys.songAttachments(songId, arrangementId);
  await queryClient.cancelQueries({ queryKey });
  const current = queryClient.getQueryData<SongAttachments>(queryKey);
  if (current === undefined) {
    void queryClient.invalidateQueries({ queryKey });
    return;
  }
  const files = { ...current, attachments: change(current.attachments) };
  queryClient.setQueryData<SongAttachments>(queryKey, files);
  savedSongFiles.write(songFilesId(songId, arrangementId), files);
};

/** Plans list their songs' files too, so an open one asks again. */
const refreshPlanFiles = (queryClient: QueryClient): void => {
  void queryClient.invalidateQueries({
    queryKey: [queryKeys.planFiles("", "")[0]],
  });
};

/**
 * Adds files to a song, one after another. The ones still going live in the mutation cache, so
 * they carry on, and show again, when the person leaves the page and comes back.
 */
export const useAddSongFiles = (songId: string, arrangementId: string) => {
  const queryClient = useQueryClient();
  const mutationKey = ["add-song-file", songId, arrangementId];
  const adding = useMutationState({
    filters: { mutationKey, status: "pending" },
    select: ({ state: { variables } }) =>
      variables instanceof AddingFile ? [variables] : [],
  }).flat();
  const { mutate } = useMutation({
    mutationKey,
    scope: { id: mutationKey.join(":") },
    mutationFn: async ({ file, name, keyId }: AddingFile) => {
      const payload = new Uint8Array(await file.arrayBuffer());
      const added = await productClient.run((api) =>
        api.songs.addAttachment({
          params: { songId, arrangementId },
          query: {
            filename: name,
            keyId: keyId ?? undefined,
            contentType: file.type === "" ? undefined : file.type,
          },
          payload,
        })
      );
      await changeSongFiles(queryClient, songId, arrangementId, (files) => [
        added,
        ...files,
      ]);
      refreshPlanFiles(queryClient);
    },
    onError: (error, failed) => {
      toast.error(failureMessage(error, `Couldn’t add ${failed.name}.`), {
        action: {
          label: "Retry",
          onClick: () => {
            mutate(failed);
          },
        },
      });
    },
  });
  const add = (files: readonly File[], keyId: string | null) => {
    const listed =
      queryClient.getQueryData<SongAttachments>(
        queryKeys.songAttachments(songId, arrangementId)
      )?.attachments ?? [];
    const taken = [
      ...listed.flatMap((file) =>
        file.keyId === keyId ? [file.filename] : []
      ),
      ...adding.flatMap((file) => (file.keyId === keyId ? [file.name] : [])),
    ];
    for (const file of files) {
      if (file.size > MAX_SONG_FILE_BYTES) {
        toast.error(`${file.name} is over ${MAX_SONG_FILE_MB} MB.`);
      } else if (file.size === 0) {
        toast.error(`${file.name} is empty.`);
      } else {
        const name = unusedFileName(file.name, taken);
        taken.push(name);
        mutate(new AddingFile(file, name, keyId));
      }
    }
  };
  return { adding, add };
};

const removeMutationKey = ["remove-song-file"];

/** Files taken off the page whose removal can still be undone, or isn't saved yet. */
export const useRemovingFileIds = (): ReadonlySet<string> =>
  new Set(
    useMutationState({
      filters: { mutationKey: removeMutationKey, status: "pending" },
      select: ({ state }) => String(state.variables),
    })
  );

/** Takes a file off the song now, and in Planning Center once the undo window passes. */
export const useRemoveSongFile = (songId: string, arrangementId: string) => {
  const queryClient = useQueryClient();
  return ({ id, keyId, name }: SongAttachment) => {
    holdWithUndo(`song-file:${id}`, `Removed ${name}`, async (undone) => {
      const removal = queryClient.getMutationCache().build(queryClient, {
        mutationKey: removeMutationKey,
        mutationFn: async (attachmentId: string) => {
          if (await undone) {
            return;
          }
          await productClient.run((api) =>
            api.songs.removeAttachment({
              params: { songId, arrangementId, attachmentId },
              query: { keyId: keyId ?? undefined },
            })
          );
          await changeSongFiles(queryClient, songId, arrangementId, (files) =>
            files.filter((file) => file.id !== attachmentId)
          );
          refreshPlanFiles(queryClient);
        },
      });
      try {
        await removal.execute(id);
      } catch (error) {
        const fallback = `Couldn’t remove ${name}.`;
        toast.error(
          error instanceof Error ? failureMessage(error, fallback) : fallback
        );
      }
    });
  };
};
