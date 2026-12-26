import type { PlanFile } from "@pcobooster/contracts/http/plan-files";
import { useEffect, useMemo } from "react";

import { usePlanFiles } from "@/hooks/use-plan-files";
import type { LoadFailure } from "@/lib/load-failure";

const NO_FILES: readonly PlanFile[] = [];

export interface AllPlanFiles {
  readonly files: readonly PlanFile[];
  readonly loading: boolean;
  /** Read since the view opened, or fresh from before: a song just added has its files here. */
  readonly current: boolean;
  readonly failure: LoadFailure | null;
}

/**
 * Every file on the plan: reads Planning Center's pages one after another while the view is
 * open, so a song's files are never missing for want of a "load more".
 */
export const useAllPlanFiles = (
  serviceTypeId: string,
  planId: string,
  enabled = true
): AllPlanFiles => {
  const query = usePlanFiles(serviceTypeId, planId, enabled);
  const {
    data,
    error,
    hasNextPage,
    isError,
    isFetching,
    isFetchingNextPage,
    fetchNextPage,
    refetch,
  } = query;
  useEffect(() => {
    if (enabled && hasNextPage && !isFetchingNextPage && !isError) {
      void fetchNextPage();
    }
  }, [enabled, hasNextPage, isFetchingNextPage, isError, fetchNextPage]);
  const files = useMemo(
    () => data?.pages.flatMap((page) => page.files) ?? NO_FILES,
    [data]
  );
  const failure: LoadFailure | null =
    error === null
      ? null
      : {
          error,
          retrying: isFetching,
          handleRetry: () => {
            // The pages already read stay; only the one that failed is read again.
            void (data === undefined ? refetch() : fetchNextPage());
          },
        };
  return {
    files,
    /** Some pages are still on their way. */
    loading: query.isPending || (hasNextPage && !isError),
    current: query.isFetchedAfterMount || !query.isStale,
    failure,
  };
};
