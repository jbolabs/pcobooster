import { useCallback } from "react";

import type { SavedAnswerCache } from "@/lib/saved-answer-cache";

/**
 * A query's `placeholderData`: the answer this browser saved last, shown until the current one
 * arrives. The query still loads as if nothing were saved, and a failed load shows as failed.
 */
export const useSavedPlaceholder = <Data>(
  cache: SavedAnswerCache<Data>,
  id: string | null
): (() => Data | undefined) =>
  useCallback(
    () => (id === null ? undefined : cache.read(id)?.data),
    [cache, id]
  );
