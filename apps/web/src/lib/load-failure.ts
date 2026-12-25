import { Forbidden } from "@pcobooster/contracts/faults/forbidden";
import type { UseQueryResult } from "@tanstack/react-query";

/** A read that didn't get through, and the way to try it again. */
export interface LoadFailure {
  readonly error: Error;
  readonly retrying: boolean;
  readonly handleRetry: () => void;
}

type Read = Pick<UseQueryResult, "data" | "error" | "isFetching" | "refetch">;

/**
 * Why some of these reads have nothing to show, so an empty list isn't taken for "none". A
 * failed refresh still has its last answer, and a read the person isn't allowed has nothing to
 * try again; neither counts.
 */
export const loadFailureOf = (reads: readonly Read[]): LoadFailure | null => {
  const failed = reads.filter(
    ({ data, error }) =>
      data === undefined && error !== null && !(error instanceof Forbidden)
  );
  const error = failed[0]?.error ?? null;
  return error === null
    ? null
    : {
        error,
        retrying: failed.some(({ isFetching }) => isFetching),
        handleRetry: () => {
          for (const { refetch } of failed) {
            void refetch();
          }
        },
      };
};
