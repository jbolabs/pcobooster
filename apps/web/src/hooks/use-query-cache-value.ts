import { notifyManager, useQueryClient } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";

const nothingYet = () => null;

/**
 * A value read from answers that other parts of the screen loaded, without asking for them.
 * `read` must be stable. The cache announces a query while the component that needs it is still
 * rendering, so changes wait for that render to end.
 */
export const useQueryCacheValue = (
  read: (queryClient: QueryClient) => string | null
): string | null => {
  const queryClient = useQueryClient();
  const subscribe = useCallback(
    (onChange: () => void) =>
      queryClient.getQueryCache().subscribe(notifyManager.batchCalls(onChange)),
    [queryClient]
  );
  return useSyncExternalStore(subscribe, () => read(queryClient), nothingYet);
};
