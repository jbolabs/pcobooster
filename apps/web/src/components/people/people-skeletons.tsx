import { useSearch } from "@tanstack/react-router";

import { PageShell } from "@/components/page-shell";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { parsePeopleDashboardView } from "@/lib/people-dashboard";

const nameWidths = ["8rem", "6rem", "9rem", "7rem", "10rem", "5rem"];
const detailWidths = ["11rem", "9rem", "12rem", "8rem", "10rem", "7rem"];

/** Avatar plus two text lines, matching the people list identity cell. */
export const PersonIdentitySkeleton = ({
  index,
  showAvatar = true,
}: {
  index: number;
  showAvatar?: boolean;
}) => (
  <div className="flex min-w-0 items-center gap-3">
    {showAvatar ? (
      <Skeleton variant="round" className="size-8 shrink-0" />
    ) : null}
    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
      <Skeleton
        variant="text"
        className="h-3.5 max-w-full"
        width={nameWidths[index % nameWidths.length]}
      />
      <Skeleton
        variant="text"
        className="h-3 max-w-full"
        width={detailWidths[index % detailWidths.length]}
      />
    </div>
  </div>
);

export const PersonLineSkeleton = ({
  index,
  showAvatar,
}: {
  index: number;
  showAvatar?: boolean;
}) => (
  <div className="px-2 py-1.5">
    <PersonIdentitySkeleton index={index} showAvatar={showAvatar} />
  </div>
);

export const PersonLineSkeletonList = ({
  rows,
  showAvatar,
}: {
  rows: number;
  showAvatar?: boolean;
}) => (
  <div className="flex flex-col">
    {Array.from({ length: rows }, (_, index) => (
      <PersonLineSkeleton key={index} index={index} showAvatar={showAvatar} />
    ))}
  </div>
);

/** The page's name and what it covers; phones name the page in the app header. */
export const PeopleTitle = () => (
  <div className="min-w-0 max-md:sr-only">
    <h1 className="truncate text-xl font-semibold tracking-tight md:text-2xl">
      People
    </h1>
    <p className="text-muted-foreground text-sm">
      Team health, who to check in with, and who is due to serve.
    </p>
  </div>
);

/** Before any activity loads: the month's shape with placeholders. */
export const MonthViewSkeleton = () => (
  <output
    className="grid shrink-0 grid-cols-1 items-start gap-3 @5xl:grid-cols-[minmax(0,1fr)_20rem]"
    aria-busy
    aria-label="Loading month view"
  >
    <div className="flex flex-col gap-3">
      <Card size="sm">
        <CardHeader>
          <Skeleton variant="text" className="h-4 w-36" />
          <Skeleton variant="text" className="mt-1 h-3.5 w-56 max-w-full" />
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: 35 }, (_, index) => (
              <Skeleton
                key={index}
                variant="control"
                className="aspect-square min-h-10 w-full sm:min-h-16"
              />
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
    <Card size="sm" className="max-md:hidden">
      <CardHeader>
        <Skeleton variant="text" className="h-4 w-28" />
      </CardHeader>
      <CardContent>
        <PersonLineSkeletonList rows={5} />
      </CardContent>
    </Card>
  </output>
);

const attentionLists = ["waiting", "check-in", "due"];

/** Team health's shape: the summary and its numbers, then three short lists of people. */
const HealthViewSkeleton = () => (
  <div className="flex shrink-0 flex-col gap-3">
    <Card size="sm">
      <CardHeader>
        <Skeleton variant="text" className="h-4 w-36" />
        <Skeleton variant="text" className="mt-1 h-3.5 w-72 max-w-full" />
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-2 @3xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} variant="control" className="h-14" />
          ))}
        </div>
      </CardContent>
    </Card>
    <div className="grid grid-cols-1 items-start gap-3 @2xl:grid-cols-2 @5xl:grid-cols-3">
      {attentionLists.map((list) => (
        <Card key={list} size="sm">
          <CardHeader>
            <Skeleton variant="text" className="h-4 w-32" />
            <Skeleton variant="text" className="mt-1 h-3.5 w-48 max-w-full" />
          </CardHeader>
          <CardContent>
            <PersonLineSkeletonList rows={3} />
          </CardContent>
        </Card>
      ))}
    </div>
  </div>
);

const positionPeopleWidths = ["18rem", "24rem", "12rem", "20rem"];

/** A team's positions: each name with its count, then the people on it. */
export const PositionRowsSkeleton = () => (
  <output className="flex flex-col" aria-busy aria-label="Loading positions">
    {positionPeopleWidths.map((width, index) => (
      <div
        key={width}
        className="flex flex-col gap-x-6 gap-y-2 py-3 first:pt-0 last:pb-0 @2xl:flex-row"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 @2xl:w-64">
          <Skeleton
            variant="text"
            className="h-3.5"
            width={nameWidths[index % nameWidths.length]}
          />
          <Skeleton variant="text" className="h-3 w-14" />
        </div>
        <Skeleton variant="text" className="h-3.5 max-w-full" width={width} />
      </div>
    ))}
  </output>
);

/** Coverage's shape: a card of positions for each team. */
export const CoverageViewSkeleton = () => (
  <div className="flex shrink-0 flex-col gap-3">
    {["first", "second"].map((team) => (
      <Card key={team} size="sm">
        <CardHeader>
          <Skeleton variant="text" className="h-4 w-44" />
        </CardHeader>
        <CardContent>
          <PositionRowsSkeleton />
        </CardContent>
      </Card>
    ))}
  </div>
);

const viewSkeletons = {
  health: HealthViewSkeleton,
  coverage: CoverageViewSkeleton,
  month: MonthViewSkeleton,
};

/** Route fallback while the People page's code loads, in the shape of the view it opens. */
export const PeoplePageSkeleton = () => {
  const view = useSearch({
    strict: false,
    select: (search) => parsePeopleDashboardView(search.view),
  });
  const ViewSkeleton = viewSkeletons[view];
  return (
    <PageShell label="Loading people" busy>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <PeopleTitle />
        <Skeleton
          variant="round"
          className="h-8 w-40 max-md:h-10 max-md:w-full"
        />
      </div>
      <div className="grid shrink-0 grid-cols-1 gap-2 md:grid-cols-[minmax(0,1fr)_16rem]">
        <Skeleton variant="round" className="h-9 pointer-coarse:h-11" />
        <Skeleton variant="round" className="h-9 pointer-coarse:h-11" />
      </div>
      <ViewSkeleton />
    </PageShell>
  );
};
