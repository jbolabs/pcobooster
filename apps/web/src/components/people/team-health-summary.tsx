import { CoverageNote } from "@/components/people/dashboard-progress";
import { Metric } from "@/components/ui/metric";
import {
  Panel,
  PanelBody,
  PanelCells,
  PanelHeading,
} from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import type { PeopleDashboardCoverage } from "@/lib/people-dashboard";
import type { TeamHealth } from "@/lib/team-health";

interface TeamHealthSummaryProps {
  health: TeamHealth;
  scopeLabel: string;
  coverage: PeopleDashboardCoverage | undefined;
  /** Activity is still loading for the people health covers. */
  isLoadingActivity: boolean;
  canLoadMore: boolean;
  onLoadMore: () => void;
}

/** Overall team health: how many are tired, serving, and scheduled. */
export const TeamHealthSummary = ({
  health,
  scopeLabel,
  coverage,
  isLoadingActivity,
  canLoadMore,
  onLoadMore,
}: TeamHealthSummaryProps) => {
  // Nothing to say until someone's activity has loaded.
  const waiting = health.memberCount === 0 && isLoadingActivity;

  return (
    <Panel>
      <PanelHeading
        title={scopeLabel}
        summary={
          <span className="flex flex-wrap items-center gap-x-3">
            {coverage === undefined ? null : (
              <CoverageNote
                coverage={coverage}
                isLoading={isLoadingActivity}
                canLoadMore={canLoadMore}
                onLoadMore={onLoadMore}
              />
            )}
          </span>
        }
      />
      <PanelBody>
        <PanelCells className="grid-cols-3">
          {waiting ? (
            Array.from({ length: 3 }, (_, index) => (
              <li key={index} className="px-3.5 py-3">
                <Skeleton variant="control" className="h-10" />
              </li>
            ))
          ) : (
            <>
              <Metric
                label="Tired right now"
                value={`${health.tiredness.tired} of ${health.tiredness.measured}`}
              />
              <Metric
                label="Served in 90 days"
                value={`${health.activeCount} of ${health.memberCount}`}
              />
              <Metric
                label="Scheduled next 30 days"
                value={`${health.scheduledAheadCount} of ${health.memberCount}`}
              />
            </>
          )}
        </PanelCells>
      </PanelBody>
    </Panel>
  );
};
