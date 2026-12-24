import type {
  SongHistory,
  SongHistoryEntry,
} from "@pcobooster/contracts/http/songs";

/** The plans a song is on already, by plan id. */
export const plansWithSong = (
  history: SongHistory | undefined
): ReadonlySet<string> =>
  new Set(
    (history?.entries ?? []).flatMap(({ planId }) =>
      planId === null ? [] : [planId]
    )
  );

/** The song's history with a plan it was just added to, in its place, newest first. */
export const withPlannedSong = (
  history: SongHistory,
  entry: SongHistoryEntry
): SongHistory => {
  if (history.entries.some(({ planId }) => planId === entry.planId)) {
    return history;
  }
  const older = history.entries.findIndex(
    ({ sortDate }) => sortDate < entry.sortDate
  );
  return {
    ...history,
    entries: history.entries.toSpliced(
      older === -1 ? history.entries.length : older,
      0,
      entry
    ),
  };
};
