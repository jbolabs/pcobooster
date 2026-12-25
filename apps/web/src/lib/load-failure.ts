import { Forbidden } from "@pcobooster/contracts/faults/forbidden";
import type { UseQueryResult } from "@tanstack/react-query";

/** A read that didn't get through, and the way to try it again. */
export interface LoadFailure {
  readonly error: Error;
  readonly retrying: boolean;
  readonly handleRetry: () => void;
}

type Read = Pick<UseQueryResult, "data" | "error" | "isFetching" | "refetch">;

/** A failed refresh still has its last answer, so it doesn't count. */
const unanswered = (reads: readonly Read[]): Read[] =>
  reads.filter(({ data, error }) => data === undefined && error !== null);

const isRefused = ({ error }: Read): boolean => error instanceof Forbidden;

const failureOf = (failed: readonly Read[]): LoadFailure | null => {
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

/**
 * Why some of these reads have nothing to show, so an empty list isn't taken for "none". A read
 * the person isn't allowed has nothing to try again, so it doesn't count.
 */
export const loadFailureOf = (reads: readonly Read[]): LoadFailure | null =>
  failureOf(unanswered(reads).filter((read) => !isRefused(read)));

/**
 * As `loadFailureOf`, for reads the page can't go without: when all that failed were refused,
 * says so.
 */
export const readFailureOf = (reads: readonly Read[]): LoadFailure | null =>
  loadFailureOf(reads) ?? failureOf(unanswered(reads));
