import { songLibrarySchema } from "@pcobooster/contracts/http/songs";
import type { SongLibrary } from "@pcobooster/contracts/http/songs";

import { createSavedAnswerCache } from "@/lib/saved-answer-cache";
import type { SavedAnswer } from "@/lib/stored-json";

const libraries = createSavedAnswerCache("song-library-v1", songLibrarySchema);
/** One library per account, and switching accounts clears saved answers. */
const LIBRARY_ID = "all";

export const readSavedSongLibrary = (): SavedAnswer<SongLibrary> | undefined =>
  libraries.read(LIBRARY_ID);

export const writeSavedSongLibrary = (library: SongLibrary): void => {
  libraries.write(LIBRARY_ID, library);
};

export const clearSavedSongLibrary = (): void => {
  libraries.clear();
};
