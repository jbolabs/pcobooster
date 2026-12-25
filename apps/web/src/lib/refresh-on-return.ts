import type { QueryClient } from "@tanstack/react-query";

/** Looking away for less than this reads nothing again. */
const REFRESH_AFTER_MS = 60 * 1000;

const isTyping = (): boolean =>
  document.activeElement?.matches("input, textarea") === true;

/**
 * Reads what an open page shows again when someone comes back to it, unless they left it in the
 * middle of typing or a change is still being saved. For queries a page has one or two of: every
 * query with this asks Planning Center at once on return.
 */
export const refreshOnReturn =
  (queryClient: QueryClient) =>
  ({
    state,
  }: {
    readonly state: { readonly dataUpdatedAt: number };
  }): "always" | false =>
    Date.now() - state.dataUpdatedAt > REFRESH_AFTER_MS &&
    queryClient.isMutating() === 0 &&
    !isTyping()
      ? "always"
      : false;
