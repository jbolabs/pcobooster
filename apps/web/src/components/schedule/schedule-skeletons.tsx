import { PageScrollArea } from "@/components/page-shell";
import { teamRosterLayoutClassNames } from "@/components/schedule/team-roster-layout";
import type { TeamRosterLayout } from "@/components/schedule/team-roster-layout";
import { ChartPane } from "@/components/songs/chart-pane";
import { ItemList } from "@/components/ui/item";
import {
  Panel,
  PanelBody,
  PanelHeader,
  PanelRows,
} from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";

/** Varied widths keep stacked skeleton rows from reading as a barcode. */
const candidateNameWidths = ["8rem", "10rem", "7rem", "9rem", "6rem", "11rem"];

export const PlanHeaderSkeleton = () => (
  <header className="mb-1 shrink-0">
    <div className="flex min-w-0 items-center justify-between gap-3">
      <div className="flex h-11 min-w-0 flex-1 flex-col justify-center gap-1.5 @4xl:h-8 @4xl:flex-row @4xl:items-center @4xl:justify-start @4xl:gap-3">
        <Skeleton variant="control" className="h-5 w-40 @4xl:h-6 @4xl:w-56" />
        <Skeleton variant="control" className="h-3.5 w-64 @4xl:h-6 @4xl:w-44" />
      </div>
      <Skeleton variant="control" className="size-8 shrink-0" />
    </div>
  </header>
);

export const CandidateListSkeleton = ({ rows = 6 }: { rows?: number }) => (
  <ItemList>
    {Array.from({ length: rows }, (_, index) => (
      <div
        key={index}
        className="flex items-center gap-2.5 px-3 py-2.5 sm:gap-4 sm:py-3"
      >
        <Skeleton variant="round" className="size-8 shrink-0" />
        <Skeleton
          variant="text"
          className="h-3.5"
          width={candidateNameWidths[index % candidateNameWidths.length]}
        />
        <div className="ml-auto hidden w-28 flex-col items-end gap-1.5 sm:flex">
          <Skeleton variant="text" className="h-3 w-10" />
          <Skeleton variant="round" className="h-1.5 w-full" />
        </div>
        <Skeleton
          variant="control"
          className="ml-auto h-8 w-9 shrink-0 sm:ml-0 sm:w-20"
        />
      </div>
    ))}
  </ItemList>
);

const skeletonTeams = [
  { key: "a", title: "7rem", positions: [2, 1, 1, 1] },
  { key: "b", title: "5rem", positions: [1, 2, 1] },
  { key: "c", title: "8rem", positions: [1, 1] },
];
const skeletonWidths = ["8rem", "6rem", "9rem", "7rem"];

/** The team panels before anything loads. */
export const TeamRosterSkeleton = ({
  layout,
}: {
  layout: TeamRosterLayout;
}) => (
  <div className={teamRosterLayoutClassNames[layout]}>
    {skeletonTeams.map((team) => (
      <Panel key={team.key} render={<div />}>
        <PanelHeader>
          <Skeleton variant="text" className="mx-2 h-3.5" width={team.title} />
        </PanelHeader>
        <PanelBody>
          {team.positions.map((people, positionIndex) => (
            <PanelRows
              key={`${team.key}-${positionIndex}`}
              className="grid grid-cols-[minmax(0,4fr)_minmax(0,5fr)] items-start"
            >
              <div className="flex h-10 items-center gap-2 px-1.5">
                <Skeleton variant="text" className="size-4" />
                <Skeleton variant="text" className="h-3 w-20" />
              </div>
              <div className="flex min-w-0 flex-col">
                {Array.from({ length: people }, (_, personIndex) => (
                  <div
                    key={personIndex}
                    className="flex h-10 items-center gap-2 px-1.5"
                  >
                    <Skeleton variant="round" className="size-8" />
                    <Skeleton
                      variant="text"
                      className="h-3"
                      width={
                        skeletonWidths[
                          (positionIndex + personIndex) % skeletonWidths.length
                        ]
                      }
                    />
                  </div>
                ))}
              </div>
            </PanelRows>
          ))}
        </PanelBody>
      </Panel>
    ))}
  </div>
);

/** The lineup's team panels before anything loads. */
export const LineupTabSkeleton = () => (
  <PageScrollArea axis="both">
    <TeamRosterSkeleton layout="row" />
  </PageScrollArea>
);

const planItemSkeletonRows = [
  { key: "a", header: true, title: "9rem" },
  { key: "b", header: false, title: "11rem" },
  { key: "c", header: false, title: "8rem" },
  { key: "d", header: false, title: "10rem" },
  { key: "e", header: true, title: "7rem" },
  { key: "f", header: false, title: "9rem" },
  { key: "g", header: false, title: "6rem" },
];

export const PlanItemListSkeleton = () => (
  <Panel className="mb-4 contain-inline-size">
    <PanelBody>
      {planItemSkeletonRows.map((row) =>
        row.header ? (
          <div
            key={row.key}
            className="bg-muted/50 flex h-10 items-center pl-8"
          >
            <Skeleton variant="text" className="h-3" width={row.title} />
          </div>
        ) : (
          <div key={row.key} className="flex min-h-12 items-center gap-3 pl-8">
            <Skeleton variant="text" className="ml-2.5 h-3 w-8" />
            <Skeleton variant="text" className="ml-4 h-3.5" width={row.title} />
          </div>
        )
      )}
    </PanelBody>
  </Panel>
);

/** A plan's times before they load. */
const BriefPanelSkeleton = ({ rows }: { rows: number }) => (
  <Panel>
    <PanelHeader>
      <Skeleton variant="text" className="mx-2 h-3.5 w-20" />
    </PanelHeader>
    <PanelBody>
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="flex min-h-11 items-center px-3.5">
          <Skeleton variant="text" className="h-3.5 w-40" />
        </div>
      ))}
    </PanelBody>
  </Panel>
);

/** The brief: the order, with the times and the team beside it when there's room. */
export const PlanBriefSkeleton = () => (
  <div className="@container">
    <div className="grid grid-cols-1 items-start gap-3 pt-1 @3xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex min-w-0 flex-col gap-3 @3xl:order-last">
        <BriefPanelSkeleton rows={3} />
        <div className="@max-3xl:hidden">
          <BriefPanelSkeleton rows={6} />
        </div>
      </div>
      <BriefPanelSkeleton rows={9} />
    </div>
  </div>
);

export const TimesTabSkeleton = () => (
  <Panel className="mx-px mt-1">
    <PanelHeader>
      <Skeleton variant="text" className="mx-2 h-3.5 w-20" />
    </PanelHeader>
    <PanelBody>
      {["7rem", "6rem", "8rem"].map((width) => (
        <div key={width} className="flex min-h-12 items-center gap-6 px-3.5">
          <Skeleton variant="text" className="h-3.5 w-52" />
          <Skeleton variant="text" className="h-3.5" width={width} />
        </div>
      ))}
    </PanelBody>
  </Panel>
);

export const PracticeTabSkeleton = () => (
  <div className="flex min-h-0 flex-1 gap-3" aria-hidden>
    <div className="flex w-60 shrink-0 flex-col gap-4 px-1.5 pt-2.5 max-lg:hidden">
      {["a", "b", "c", "d", "e", "f"].map((row) => (
        <Skeleton key={row} variant="text" className="h-4 w-full" />
      ))}
    </div>
    <div
      className="group/panes flex min-w-0 flex-1 flex-col gap-3"
      data-to-edge
    >
      <div className="flex min-h-8 items-center">
        <Skeleton variant="text" className="h-5 w-56" />
      </div>
      <ChartPane>
        <div className="flex flex-col gap-3 p-4">
          <Skeleton variant="text" className="h-4 w-64" />
          <Skeleton variant="text" className="h-4 w-60" />
          <Skeleton variant="text" className="h-4 w-52" />
        </div>
      </ChartPane>
    </div>
  </div>
);

const planAgendaSkeletonDays = [2, 1, 3, 1, 2, 1];

export const PlanAgendaSkeleton = () => (
  <div data-tour-loading className="flex flex-col">
    <Skeleton variant="text" className="mt-4 mb-3 h-3.5 w-28" />
    <Panel>
      <PanelBody>
        {planAgendaSkeletonDays.map((rowCount, dayIndex) => (
          <div key={dayIndex} className="flex">
            <div className="flex w-17 shrink-0 items-center pl-3.5">
              <Skeleton variant="text" className="h-3.5 w-11" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              {Array.from({ length: rowCount }, (_, rowIndex) => (
                <div
                  key={rowIndex}
                  className="flex min-h-14 flex-col justify-center gap-2 px-3.5 md:min-h-11 md:flex-row md:items-center md:justify-start"
                >
                  <Skeleton variant="text" className="h-3.5 w-36" />
                  <Skeleton variant="text" className="h-3.5 w-56 max-w-full" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </PanelBody>
    </Panel>
  </div>
);
