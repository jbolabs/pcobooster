import { useParams, useSearch } from "@tanstack/react-router";

import { PageShell } from "@/components/page-shell";
import { PlanHeaderFallback } from "@/components/schedule/plan-header-fallback";
import { PlanOverviewSkeleton } from "@/components/schedule/plan-overview-cards";
import type { PlanRef } from "@/components/schedule/plan-overview-cards";
import {
  CandidateListSkeleton,
  LineupTabSkeleton,
  PlanAgendaSkeleton,
  PlanBriefSkeleton,
  PlanItemListSkeleton,
  PracticeTabSkeleton,
  TeamRosterSkeleton,
  TimesTabSkeleton,
} from "@/components/schedule/schedule-skeletons";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Mirrors the services selector: your services, filters, then the plan agenda. */
export const SchedulePlansFallback = () => (
  <PageShell label="Loading services" busy>
    <Skeleton className="h-28 w-full shrink-0" />
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap gap-2 py-2 md:pt-0 md:pb-1 lg:flex-nowrap">
        <Skeleton
          variant="round"
          className="h-9 w-full lg:min-w-0 lg:flex-1 pointer-coarse:h-11"
        />
        <Skeleton
          variant="round"
          className="h-9 min-w-0 flex-1 lg:w-45 lg:flex-none pointer-coarse:h-11"
        />
        <Skeleton variant="round" className="h-9 w-24 pointer-coarse:h-11" />
        <Skeleton variant="round" className="h-9 w-28 pointer-coarse:h-11" />
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">
        <PlanAgendaSkeleton />
      </div>
    </div>
  </PageShell>
);

/** The plan builder: its header, then the run sheet. */
const AssignSkeleton = () => (
  <div className="flex min-h-0 w-full flex-1 flex-col gap-3 sm:gap-4 lg:flex-row">
    <aside className="hidden min-h-0 w-[min(22rem,34vw)] shrink-0 overflow-hidden lg:block">
      <TeamRosterSkeleton layout="stack" />
    </aside>
    <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 sm:gap-4">
      <div className="flex flex-col gap-2 sm:gap-3 xl:flex-row xl:justify-between">
        <Skeleton variant="control" className="h-6 w-40 sm:h-7" />
        <Skeleton
          variant="round"
          className="h-8 w-full sm:max-w-sm xl:max-w-72"
        />
      </div>
      <CandidateListSkeleton />
    </section>
  </div>
);

/** Each view's own loading state, so the page doesn't change shape as it loads. */
const ViewSkeleton = ({
  view,
  hasSlot,
  plan,
}: {
  view: string | undefined;
  /** The address names a position, so phones open its people. */
  hasSlot: boolean;
  plan: PlanRef;
}) => {
  if (view === "plan") {
    return <PlanItemListSkeleton />;
  }
  if (view === "lineup") {
    return <LineupTabSkeleton />;
  }
  if (view === "times") {
    return <TimesTabSkeleton />;
  }
  if (view === "brief") {
    return <PlanBriefSkeleton />;
  }
  if (view === "assign") {
    return (
      <>
        {/* Phones pick a position from the lineup first. */}
        {hasSlot ? null : (
          <div className="flex min-h-0 flex-1 flex-col md:hidden">
            <LineupTabSkeleton />
          </div>
        )}
        <div
          className={cn(
            "flex min-h-0 flex-1 flex-col",
            !hasSlot && "max-md:hidden"
          )}
        >
          <AssignSkeleton />
        </div>
      </>
    );
  }
  if (view === "practice") {
    return <PracticeTabSkeleton />;
  }
  return <PlanOverviewSkeleton plan={plan} />;
};

/** The plan header, then the skeleton of the view being opened. */
export const SchedulePlanWorkspaceFallback = () => {
  const {
    serviceTypeId = "",
    planId = "",
    view,
  } = useParams({ strict: false });
  const { positionId } = useSearch({ strict: false });
  return (
    <PageShell layout="fill" label="Loading plan" busy>
      <PlanHeaderFallback />
      <div className="flex min-h-0 flex-1 flex-col">
        <ViewSkeleton
          view={view}
          hasSlot={positionId !== undefined}
          plan={{ serviceTypeId, planId }}
        />
      </div>
    </PageShell>
  );
};
