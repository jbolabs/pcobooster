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

/** Whom a new file is for: every key, or the one the page shows. */
export interface FileTarget {
  readonly keyId: string | null;
  readonly label: string;
}

/** A file or link being added, before Planning Center has given it an id. */
export class AddingFile {
  readonly id = crypto.randomUUID();
  readonly name: string;
  /** The key it is for; null for every key. */
  readonly keyId: string | null;
  /** The file, or a link's address. */
  readonly source: File | string;

  constructor(source: File | string, name: string, keyId: string | null) {
    this.source = source;
    this.name = name;
    this.keyId = keyId;
  }
}

const sendSongFile = async (
  songId: string,
  arrangementId: string,
  { source, name, keyId }: AddingFile
): Promise<SongAttachment> => {
  const params = { songId, arrangementId };
  const target = { keyId: keyId ?? undefined };
  if (!(source instanceof File)) {
    return await productClient.run((api) =>
      api.songs.addLink({ params, payload: { ...target, url: source, name } })
    );
  }
  const payload = new Uint8Array(await source.arrayBuffer());
  return await productClient.run((api) =>
    api.songs.addAttachment({
      params,
      query: {
        ...target,
        filename: name,
        contentType: source.type === "" ? undefined : source.type,
      },
      payload,
    })
  );
};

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
 * Adds files and links to a song, one after another. The ones still going live in the mutation cache, so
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
    mutationFn: async (file: AddingFile) => {
      const added = await sendSongFile(songId, arrangementId, file);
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
  const takenNames = (keyId: string | null): string[] => [
    ...(
      queryClient.getQueryData<SongAttachments>(
        queryKeys.songAttachments(songId, arrangementId)
      )?.attachments ?? []
    ).flatMap((file) => (file.keyId === keyId ? [file.filename] : [])),
    ...adding.flatMap((file) => (file.keyId === keyId ? [file.name] : [])),
  ];
  const add = (files: readonly File[], keyId: string | null) => {
    const taken = takenNames(keyId);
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
  const addLink = (url: string, name: string, keyId: string | null) => {
    mutate(new AddingFile(url, unusedFileName(name, takenNames(keyId)), keyId));
  };
  return { adding, add, addLink };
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
