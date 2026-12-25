import type { UseQueryResult } from "@tanstack/react-query";

/**
 * Whether a read has been asked for and has no answer yet. Query's own `isLoading` turns false
 * offline, where the read waits for the connection, so an unread list would look like an empty one.
 */
export const isWaiting = ({
  isPending,
  fetchStatus,
}: Pick<UseQueryResult, "isPending" | "fetchStatus">): boolean =>
  isPending && fetchStatus !== "idle";
