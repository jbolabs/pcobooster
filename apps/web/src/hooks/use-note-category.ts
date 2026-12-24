import { noteCategories } from "@pcobooster/planning-center-models/plan-item-cues";
import type { PlanItem } from "@pcobooster/planning-center-models/types";

import { useBrowserStorage } from "@/hooks/use-browser-storage";

const STORAGE_KEY = "run-sheet:note-category";

/**
 * Whose notes the run sheet shows, kept in this browser: a sound tech reads Sound's on every
 * plan. Null shows everyone's, also on a plan that doesn't use the chosen category.
 */
export const useNoteCategory = (items: readonly PlanItem[]) => {
  const [stored, chooseCategory] = useBrowserStorage(STORAGE_KEY);
  const categories = noteCategories(items);
  const category =
    stored !== null && categories.includes(stored) ? stored : null;
  return { categories, category, chooseCategory };
};
