import type { SavedSetState, SaveProgress } from "./saved-sets";

/** What the run sheet's summary says about the saved set; nothing until there is one. */
export const offlineLabel = (
  set: {
    readonly state: SavedSetState;
    readonly progress: SaveProgress | null;
  } | null
): string[] => {
  if (set === null) {
    return [];
  }
  const { state, progress } = set;
  if (progress !== null) {
    return [
      progress.total === 0
        ? "Saving"
        : `Saving ${progress.done} of ${progress.total}`,
    ];
  }
  return state === "saved" ? ["Saved offline"] : [];
};
