import { readBlockedTimesByPerson } from "@pcobooster/client/blocked-times";
import type {
  BlockedTimesByPerson,
  BlockedTimesWindow,
} from "@pcobooster/client/blocked-times";
import type { QueryClient } from "@tanstack/react-query";

import { queryKeys } from "@/lib/query-keys";
import { inQuietTurn } from "@/lib/read-quietly";
import { productClient } from "@/product-client";

/** When each person is blocked out in the window, read behind everything on screen. */
export const readBlockedTimes = async (
  queryClient: QueryClient,
  personIds: readonly string[],
  window: BlockedTimesWindow,
  options: {
    readonly signal: AbortSignal;
    readonly onProgress?: (known: BlockedTimesByPerson) => void;
  }
): Promise<BlockedTimesByPerson> =>
  await readBlockedTimesByPerson(
    {
      queryClient,
      client: productClient,
      inQuietTurn,
      queryKey: queryKeys.blockedTimes,
    },
    personIds,
    window,
    options
  );
