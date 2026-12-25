import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { useFeatures } from "../../app-shell/features";
import { failureMessage, useProductClient } from "../../app-shell/queries";
import { usePersistSavedSets } from "../../app-shell/saved-set-storage";
import { useReadVisibility } from "../../app-shell/visible-queries";
import { playHaptic } from "../../design/haptics";
import { useClock } from "../../lib/environment";
import { useToasts } from "../../lib/toasts";
import type { PlanIds } from "../plan/reads";
import { previewFiles } from "../songs/preview-files";
import {
  removeSavedSet,
  savedSetState,
  savedSetsQuery,
  saveSet,
  savingQuery,
} from "./saved-sets";
import type { SavedSetState, SaveProgress } from "./saved-sets";

export interface SavedSetControls {
  readonly state: SavedSetState;
  /** The save under way, if any. */
  readonly progress: SaveProgress | null;
  readonly save: () => void;
  readonly remove: () => void;
}

/** Saving the plan's songs to the device; null without songs, or while Practice is off. */
export const useSavedSet = (
  ids: PlanIds,
  items: readonly PlanItem[]
): SavedSetControls | null => {
  const context = useProductClient();
  const cache = useQueryClient();
  const persist = usePersistSavedSets();
  const clock = useClock();
  const toasts = useToasts();
  const { practice, chordCharts } = useFeatures();
  const { scope } = context;
  // Coming back to the screen checks again: the system may have cleared a recording meanwhile.
  useReadVisibility();
  useQuery(savedSetsQuery(scope));
  const { data: progress = null } = useQuery(savingQuery(scope, ids.planId));
  const hasSongs = items.some((item) => item.itemType === "song");
  if (!practice || !chordCharts || !hasSongs) {
    return null;
  }
  const save = async () => {
    try {
      const failed = await saveSet({
        context,
        cache,
        previews: previewFiles,
        ids,
        now: clock.now(),
        persist,
      });
      if (failed === 0) {
        playHaptic("success");
      } else {
        toasts.showError(
          failed === 1
            ? "One file didn’t save."
            : `${failed} files didn’t save.`,
          { detail: "The rest are ready offline. Save again to retry." }
        );
      }
    } catch (error) {
      toasts.showError("Couldn’t save this set.", {
        detail: error instanceof Error ? failureMessage(error) : undefined,
      });
    }
  };
  return {
    state: savedSetState(cache, scope, previewFiles, ids),
    progress,
    save: () => {
      if (progress === null) {
        void save();
      }
    },
    remove: () => {
      void removeSavedSet({
        scope,
        cache,
        previews: previewFiles,
        planId: ids.planId,
        persist,
      });
    },
  };
};
