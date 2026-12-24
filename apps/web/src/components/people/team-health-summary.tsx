import { Activity } from "lucide-react";

import { CoverageNote } from "@/components/people/dashboard-progress";
import { Metric } from "@/components/ui/metric";
import {
  Panel,
  PanelBody,
  PanelCells,
  PanelHeading,
  PanelSection,
} from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { describeCoverage } from "@/lib/people-dashboard";
import type { PeopleDashboardCoverage } from "@/lib/people-dashboard";
import type { TeamHealth, TeamHealthStatus } from "@/lib/team-health";
import { cn } from "@/lib/utils";

const statusLabel: Record<TeamHealthStatus, string> = {
  steady: "Steady",
  tired: "Tired",
  stretched: "Stretched",
  thin: "Thin",
};

const statusTone: Record<TeamHealthStatus, string> = {
  steady: "bg-status-confirmed/12 text-status-confirmed",
  stretched: "bg-status-scheduled/15 text-status-scheduled",
  tired: "bg-status-declined/12 text-status-declined",
  thin: "bg-status-declined/12 text-status-declined",
};

const percent = (value: number) => `${Math.round(value * 100)}%`;

const share = (count: number, total: number) =>
  total === 0 ? 0 : count / total;

interface TeamHealthSummaryProps {
  health: TeamHealth;
  scopeLabel: string;
  coverage: PeopleDashboardCoverage | undefined;
  /** Activity is still loading for the people health covers. */
  isLoadingActivity: boolean;
  canLoadMore: boolean;
  onLoadMore: () => void;
}

/** Overall team health: a plain-language verdict and the numbers behind it. */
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
  const declineShare =
    health.requests === 0 ? null : health.declined / health.requests;
  // A verdict could flip while more people load, so it waits for them.
  const status = isLoadingActivity ? null : health.status;

  return (
    <Panel>
      <PanelHeading
        icon={<Activity />}
        title={scopeLabel}
        summary={
          status === null ? undefined : (
            <span
              className={cn(
                "inline-block rounded-full px-2 py-0.5 text-xs font-medium",
                statusTone[status]
              )}
            >
              {statusLabel[status]}
            </span>
          )
        }
      />
      <PanelBody>
        {coverage === undefined ||
        describeCoverage(coverage, isLoadingActivity) === null ? null : (
          <PanelSection>
            <div className="text-muted-foreground">
              <CoverageNote
                coverage={coverage}
                isLoading={isLoadingActivity}
                canLoadMore={canLoadMore}
                onLoadMore={onLoadMore}
              />
            </div>
          </PanelSection>
        )}
        <PanelCells className="grid-cols-2 @max-3xl:*:last:col-span-2 @3xl:grid-cols-5">
          {waiting ? (
            Array.from({ length: 5 }, (_, index) => (
              <li key={index} className="px-3.5 py-3">
                <Skeleton variant="control" className="h-12" />
              </li>
            ))
          ) : (
            <>
              <Metric
                label="Tired right now"
                value={`${health.tiredness.tired} of ${health.tiredness.measured}`}
                meter={share(health.tiredness.tired, health.tiredness.measured)}
                tone={health.tiredness.wornOut ? "negative" : "attention"}
              />
              <Metric
                label="Served in 90 days"
                value={`${health.activeCount} of ${health.memberCount}`}
                meter={share(health.activeCount, health.memberCount)}
                tone={health.status === "thin" ? "negative" : "positive"}
              />
              <Metric
                label="Scheduled next 30 days"
                value={`${health.scheduledAheadCount} of ${health.memberCount}`}
                meter={share(health.scheduledAheadCount, health.memberCount)}
              />
              <Metric
                label="Declined in 6 months"
                value={declineShare === null ? "-" : percent(declineShare)}
                meter={declineShare ?? 0}
                tone="negative"
              />
              <Metric
                label={
                  health.topShare === null
                    ? "Served by the busiest"
                    : `Served by the busiest ${health.topCount}`
                }
                value={
                  health.topShare === null ? "-" : percent(health.topShare)
                }
                meter={health.topShare ?? 0}
                tone={status === "stretched" ? "attention" : "neutral"}
              />
            </>
          )}
        </PanelCells>
      </PanelBody>
    </Panel>
  );
};
