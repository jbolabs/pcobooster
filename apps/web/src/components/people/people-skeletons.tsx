import { useSearch } from "@tanstack/react-router";

import { PackedColumns } from "@/components/packed-columns";
import { PageShell } from "@/components/page-shell";
import {
  Panel,
  PanelBody,
  PanelCells,
  PanelHeader,
} from "@/components/ui/panel";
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
  <div className="px-3.5 py-2">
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
  <div className="divide-border/60 flex flex-col divide-y">
    {Array.from({ length: rows }, (_, index) => (
      <PersonLineSkeleton key={index} index={index} showAvatar={showAvatar} />
    ))}
  </div>
);

/** The page's name, for screen readers: the app header already shows it. */
export const PeopleTitle = () => <h1 className="sr-only">People</h1>;

/** Before any activity loads: the month's shape with placeholders. */
export const MonthViewSkeleton = () => (
  <output
    className="grid shrink-0 grid-cols-1 items-start gap-3 @5xl:grid-cols-[minmax(0,1fr)_20rem]"
    aria-busy
    aria-label="Loading month view"
  >
    <div className="flex flex-col gap-3">
      <Panel>
        <PanelHeader>
          <div className="pl-2">
            <Skeleton variant="text" className="h-4 w-36" />
          </div>
        </PanelHeader>
        <PanelBody>
          <div className="grid grid-cols-7 gap-1.5 p-3.5">
            {Array.from({ length: 35 }, (_, index) => (
              <Skeleton
                key={index}
                variant="control"
                className="aspect-square min-h-10 w-full sm:min-h-16"
              />
            ))}
          </div>
        </PanelBody>
      </Panel>
    </div>
    <Panel className="max-md:hidden">
      <PanelHeader>
        <div className="pl-2">
          <Skeleton variant="text" className="h-4 w-28" />
        </div>
      </PanelHeader>
      <PanelBody>
        <PersonLineSkeletonList rows={5} />
      </PanelBody>
    </Panel>
  </output>
);

const attentionLists = ["waiting", "check-in", "due"];

/** Team health's shape: the summary and its numbers, then three short lists of people. */
const HealthViewSkeleton = () => (
  <div className="flex shrink-0 flex-col gap-3">
    <Panel>
      <PanelHeader>
        <div className="pl-2">
          <Skeleton variant="text" className="h-4 w-36" />
        </div>
      </PanelHeader>
      <PanelBody>
        <PanelCells className="grid-cols-2 @3xl:grid-cols-5">
          {Array.from({ length: 5 }, (_, index) => (
            <li key={index} className="px-3.5 py-3">
              <Skeleton variant="control" className="h-12" />
            </li>
          ))}
        </PanelCells>
      </PanelBody>
    </Panel>
    <PackedColumns
      cards={attentionLists.map((list) => ({
        key: list,
        rows: 3,
        card: (
          <Panel>
            <PanelHeader>
              <div className="pl-2">
                <Skeleton variant="text" className="h-4 w-32" />
              </div>
            </PanelHeader>
            <PanelBody>
              <PersonLineSkeletonList rows={3} />
            </PanelBody>
          </Panel>
        ),
      }))}
    />
  </div>
);

const positionPeopleWidths = ["18rem", "24rem", "12rem", "20rem"];

/** A team's positions: each name with its count, then the people on it. */
export const PositionRowsSkeleton = () => (
  <output
    className="divide-border/60 flex flex-col divide-y"
    aria-busy
    aria-label="Loading positions"
  >
    {positionPeopleWidths.map((width, index) => (
      <div
        key={width}
        className="flex flex-col gap-x-6 gap-y-2 px-3.5 py-3 @2xl:flex-row"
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

/** Coverage's shape: a panel of positions for each team. */
export const CoverageViewSkeleton = () => (
  <div className="flex shrink-0 flex-col gap-3">
    {["first", "second"].map((team) => (
      <Panel key={team}>
        <PanelHeader>
          <Skeleton variant="text" className="mx-2 h-4 w-44" />
        </PanelHeader>
        <PanelBody>
          <PositionRowsSkeleton />
        </PanelBody>
      </Panel>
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
      <PeopleTitle />
      <div className="grid shrink-0 grid-cols-1 gap-2 md:grid-cols-[minmax(0,1fr)_16rem_15rem]">
        <Skeleton
          variant="round"
          className="h-9 md:order-last pointer-coarse:h-11"
        />
        <Skeleton variant="round" className="h-9 pointer-coarse:h-11" />
        <Skeleton variant="round" className="h-9 pointer-coarse:h-11" />
      </div>
      <ViewSkeleton />
    </PageShell>
  );
};
