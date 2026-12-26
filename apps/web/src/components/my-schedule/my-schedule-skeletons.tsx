import { PageShell } from "@/components/page-shell";
import { SectionHeader } from "@/components/section-header";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";

export const PAGE_GRID =
  "grid grid-cols-1 items-start gap-3 @4xl:grid-cols-[minmax(0,1fr)_20rem] @4xl:grid-rows-[auto_auto_minmax(0,1fr)]";

export const ScheduleRowsSkeleton = ({ rows }: { rows: number }) => (
  <PanelBody>
    {Array.from({ length: rows }, (_, index) => (
      <div key={index} className="flex items-center gap-4 px-3.5 py-3">
        <Skeleton variant="text" className="h-3.5 w-20 shrink-0 self-start" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton variant="text" className="h-3.5 w-40 max-w-full" />
          <Skeleton variant="text" className="h-3.5 w-64 max-w-full" />
        </div>
      </div>
    ))}
  </PanelBody>
);

export const MySchedulePageSkeleton = () => (
  <PageShell label="Loading my schedule" busy>
    <SectionHeader title="My schedule" />
    <div className={PAGE_GRID}>
      <Panel>
        <PanelHeader>
          <Skeleton variant="text" className="mx-2 h-3.5 w-28" />
        </PanelHeader>
        <ScheduleRowsSkeleton rows={5} />
      </Panel>
      <div className="w-full @4xl:row-span-3">
        <Skeleton className="h-80 w-full" />
      </div>
    </div>
  </PageShell>
);
