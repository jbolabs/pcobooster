import { Button } from "@/components/ui/button";
import { describeCoverage } from "@/lib/people-dashboard";
import type { PeopleDashboardCoverage } from "@/lib/people-dashboard";

/** "Based on the first 48 of 230 people · Load more", or nothing once everyone is in. */
export const CoverageNote = ({
  coverage,
  isLoading,
  canLoadMore,
  onLoadMore,
}: {
  coverage: PeopleDashboardCoverage;
  isLoading: boolean;
  canLoadMore: boolean;
  onLoadMore: () => void;
}) => {
  const text = describeCoverage(coverage, isLoading);
  if (text === null) {
    return null;
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1">
      <span>
        {text}
        {canLoadMore ? null : "."}
      </span>
      {canLoadMore ? (
        <Button variant="link" size="xs" onClick={onLoadMore}>
          Load more
        </Button>
      ) : null}
    </span>
  );
};

interface PeopleDashboardProgressProps {
  coverage: PeopleDashboardCoverage | undefined;
  isLoadingActivity: boolean;
  failedBatchCount: number;
  onRetry: () => void;
}

/** A retry when some schedules failed; screen readers also hear that they are loading. */
export const PeopleDashboardProgress = ({
  coverage,
  isLoadingActivity,
  failedBatchCount,
  onRetry,
}: PeopleDashboardProgressProps) => {
  if (
    coverage === undefined ||
    (!isLoadingActivity && failedBatchCount === 0)
  ) {
    return null;
  }
  if (failedBatchCount === 0) {
    // The loading bar and the summary's "16 of 40 people" already show this.
    return <output className="sr-only">Loading schedules</output>;
  }
  return (
    <div
      className="text-muted-foreground flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs"
      aria-live="polite"
    >
      <span className="text-destructive">Couldn’t load some schedules.</span>
      <Button variant="outline" size="xs" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
};
