import { PageShell } from "@/components/page-shell";
import { Skeleton } from "@/components/ui/skeleton";

export const CellSkeleton = () => (
  <span className="flex min-h-10 items-center gap-2 px-1.5">
    <Skeleton variant="round" className="size-6 shrink-0" />
    <Skeleton variant="text" className="h-3.5 w-24" />
  </span>
);

const skeletonRows = ["a", "b", "c", "d", "e", "f", "g", "h"];

export const WeeksGridSkeleton = () => (
  <div className="flex flex-col gap-3" aria-busy aria-label="Loading weeks">
    {skeletonRows.map((row) => (
      <div key={row} className="flex gap-6">
        <Skeleton variant="text" className="h-4 w-24 shrink-0" />
        <CellSkeleton />
        <CellSkeleton />
        <CellSkeleton />
      </div>
    ))}
  </div>
);

export const WeeksPageSkeleton = () => (
  <PageShell label="Loading weeks" busy>
    <Skeleton variant="round" className="h-9 w-48" />
    <WeeksGridSkeleton />
  </PageShell>
);
