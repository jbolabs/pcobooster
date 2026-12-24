import { PageShell } from "@/components/page-shell";
import { Skeleton } from "@/components/ui/skeleton";

export const PAGE_GRID =
  "grid grid-cols-1 items-start gap-x-12 gap-y-8 @4xl:grid-cols-[minmax(0,1fr)_20rem] @4xl:grid-rows-[auto_minmax(0,1fr)]";

export const ScheduleRowsSkeleton = ({ rows }: { rows: number }) => (
  <div className="flex flex-col gap-6 py-3">
    {Array.from({ length: rows }, (_, index) => (
      <div key={index} className="flex items-center gap-4">
        <Skeleton variant="text" className="h-9 w-14 shrink-0" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton variant="text" className="h-3.5 w-40 max-w-full" />
          <Skeleton variant="text" className="h-3.5 w-64 max-w-full" />
        </div>
      </div>
    ))}
  </div>
);

export const MySchedulePageSkeleton = () => (
  <PageShell label="Loading my schedule" busy>
    <div className={PAGE_GRID}>
      <ScheduleRowsSkeleton rows={5} />
      <Skeleton className="aspect-square w-full max-w-sm @4xl:row-span-2" />
    </div>
  </PageShell>
);
