import { InlineRetry } from "@/components/inline-retry";
import { LoadErrorAlert } from "@/components/load-error";
import { Button } from "@/components/ui/button";
import { describeCoverage, noSchedulesLoaded } from "@/lib/people-dashboard";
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
  /** Why some schedules are missing; null when none failed. */
  error: Error | null;
  retrying: boolean;
  onRetry: () => void;
}

/** A retry when some schedules failed; screen readers also hear that they are loading. */
export const PeopleDashboardProgress = ({
  coverage,
  isLoadingActivity,
  error,
  retrying,
  onRetry,
}: PeopleDashboardProgressProps) => {
  if (coverage === undefined || (!isLoadingActivity && error === null)) {
    return null;
  }
  if (error === null) {
    // The loading bar and the summary's "16 of 40 people" already show this.
    return <output className="sr-only">Loading schedules</output>;
  }
  if (noSchedulesLoaded(coverage) && !isLoadingActivity) {
    return (
      <LoadErrorAlert
        title="Couldn’t load schedules"
        error={error}
        retrying={retrying}
        onRetry={onRetry}
      />
    );
  }
  return (
    <InlineRetry
      label="Couldn’t load some schedules."
      failure={{ error, retrying, handleRetry: onRetry }}
    />
  );
};
