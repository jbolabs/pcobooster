import { useSearch } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { PageShell } from "@/components/page-shell";
import { SectionHeader } from "@/components/section-header";
import { SongPageHeaderSkeleton } from "@/components/songs/song-page-header";
import {
  Panel,
  PanelBody,
  PanelCells,
  PanelHeader,
} from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { parseSongsView } from "@/lib/songs-view";
import type { SongsView } from "@/lib/songs-view";
import { cn } from "@/lib/utils";

export const SongRowsSkeleton = ({ rows }: { rows: number }) => (
  <output className="block shrink-0" aria-busy aria-label="Loading songs">
    <Panel>
      <PanelHeader>
        <div className="pl-2">
          <Skeleton variant="text" className="h-3.5 w-20" />
        </div>
      </PanelHeader>
      <PanelBody>
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="flex min-h-14 flex-col justify-center gap-2 px-3.5 sm:min-h-11 sm:flex-row sm:items-center sm:justify-between"
          >
            <Skeleton variant="text" className="h-3.5 w-48 max-w-full" />
            <Skeleton variant="text" className="h-3 w-32 max-w-full" />
            <Skeleton variant="text" className="h-3 w-20 max-sm:hidden" />
          </div>
        ))}
      </PanelBody>
    </Panel>
  </output>
);

/** The page's name, for screen readers: the app header already shows it. */
export const SongsTitle = () => <SectionHeader title="Songs" />;

/** One set's songs: the title, then its key at the edge. */
export const SetSongsSkeleton = () => (
  <output
    className="flex flex-col gap-3.5 py-1.5"
    aria-busy
    aria-label="Loading songs"
  >
    {["10rem", "8rem", "11rem", "9rem"].map((width) => (
      <span key={width} className="flex justify-between gap-3">
        <Skeleton variant="text" className="h-3.5" width={width} />
        <Skeleton variant="text" className="h-3.5 w-4" />
      </span>
    ))}
  </output>
);

/** Sets before its plans load: a panel of dated sets. */
export const RecentSetsSkeleton = () => (
  <Panel>
    <PanelHeader>
      <div className="pl-2">
        <Skeleton variant="text" className="h-3.5 w-20" />
      </div>
    </PanelHeader>
    <PanelBody>
      <PanelCells className="@xl:grid-cols-2 @4xl:grid-cols-3">
        {["a", "b", "c", "d", "e", "f"].map((set) => (
          <li key={set} className="flex min-w-0 flex-col gap-1.5 p-3.5">
            <Skeleton variant="text" className="my-1 h-3.5 w-24" />
            <SetSongsSkeleton />
          </li>
        ))}
      </PanelCells>
    </PanelBody>
  </Panel>
);

/** The rotation's column widths, shared so the loading grid lines up with the loaded one. */
export const rotationSongWidth = "md:w-56 md:min-w-56 md:max-w-56";
export const rotationDateWidth = "w-16 min-w-16";

const rotationColumns = ["a", "b", "c", "d", "e", "f", "g", "h"];

/** The rotation before its services load: songs down the side, a key here and there. */
export const RotationSkeleton = () => (
  <output className="block pt-1" aria-busy aria-label="Loading songs">
    <Panel>
      <div className="h-16" />
      <PanelBody>
        {Array.from({ length: 12 }, (_, row) => (
          <div
            key={row}
            className="flex min-h-14 items-center md:min-h-11 md:overflow-hidden"
          >
            <span className={`${rotationSongWidth} px-3.5 max-md:flex-1`}>
              <Skeleton variant="text" className="h-3.5 w-36" />
            </span>
            <span className={`${rotationDateWidth} px-2.5`}>
              <Skeleton variant="text" className="ml-auto h-3.5 w-4" />
            </span>
            {rotationColumns.map((column, index) => (
              <span
                key={column}
                className={`${rotationDateWidth} px-2 max-md:hidden`}
              >
                {(row + index) % 3 === 0 ? (
                  <Skeleton variant="text" className="h-3.5 w-5" />
                ) : null}
              </span>
            ))}
          </div>
        ))}
      </PanelBody>
    </Panel>
  </output>
);

const LibrarySkeleton = () => (
  <>
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 max-md:-mt-1 lg:grid-cols-[minmax(0,1fr)_9rem_10rem_auto]">
      <Skeleton variant="round" className="h-9 pointer-coarse:h-11" />
      <Skeleton
        variant="round"
        className="h-9 w-28 max-md:w-9 lg:order-last pointer-coarse:h-11 max-md:pointer-coarse:w-11"
      />
      <div className="col-span-full grid grid-cols-2 gap-2 lg:contents">
        <Skeleton variant="round" className="h-9 pointer-coarse:h-11" />
        <Skeleton variant="round" className="h-9 pointer-coarse:h-11" />
      </div>
    </div>
    <SongRowsSkeleton rows={10} />
  </>
);

const viewSkeletons: Record<SongsView, ReactNode> = {
  library: <LibrarySkeleton />,
  sets: <RecentSetsSkeleton />,
  rotation: <RotationSkeleton />,
};

export const SongsPageSkeleton = () => {
  const view = useSearch({
    strict: false,
    select: (search) => parseSongsView(search.view),
  });
  return (
    <PageShell
      label="Loading songs"
      busy
      layout={view === "rotation" ? "fill" : "scroll"}
    >
      <SongsTitle />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Skeleton
          variant="round"
          className="h-9 w-60 max-md:w-full pointer-coarse:h-11"
        />
        {view === "library" ? null : (
          <Skeleton
            variant="round"
            className="h-9 w-36 max-md:w-full pointer-coarse:h-11"
          />
        )}
      </div>
      {viewSkeletons[view]}
    </PageShell>
  );
};

/** A person's page layout: the working column, then a rail of facts beside it when there are any. */
export const SongPageLayout = ({
  main,
  rail,
}: {
  main: ReactNode;
  rail: ReactNode;
}) => (
  <div
    className={cn(
      "grid grid-cols-1 items-start gap-3",
      rail !== null && "@5xl:grid-cols-[minmax(0,1fr)_20rem]"
    )}
  >
    <section className="flex min-w-0 flex-col gap-3">{main}</section>
    {rail === null ? null : (
      <aside className="flex min-w-0 flex-col gap-3">{rail}</aside>
    )}
  </div>
);

const STAT_SKELETONS = ["key", "tempo", "meter", "length"];

const CardSkeleton = ({ rows }: { rows: number }) => (
  <Panel>
    <PanelHeader>
      <div className="pl-2">
        <Skeleton variant="text" className="h-3.5 w-24" />
      </div>
    </PanelHeader>
    <PanelBody>
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="flex min-h-11 items-center px-3.5">
          <Skeleton variant="text" className="h-3.5 w-full" />
        </div>
      ))}
    </PanelBody>
  </Panel>
);

/** The arrangement's numbers, files, and schedule, beside its sequence and notes. */
export const SongBodySkeleton = () => (
  <SongPageLayout
    main={
      <>
        <output className="block" aria-busy aria-label="Loading arrangement">
          <Panel>
            <PanelCells className="grid-cols-2 @3xl:grid-cols-4">
              {STAT_SKELETONS.map((stat) => (
                <li key={stat} className="px-3.5 py-3">
                  <Skeleton variant="text" className="h-3 w-12" />
                  <Skeleton variant="text" className="mt-2 h-4 w-16" />
                </li>
              ))}
            </PanelCells>
          </Panel>
        </output>
        <CardSkeleton rows={3} />
        <CardSkeleton rows={4} />
      </>
    }
    rail={<CardSkeleton rows={2} />}
  />
);

export const SongPageSkeleton = () => (
  <PageShell label="Loading song" busy>
    <header className="flex shrink-0">
      <SongPageHeaderSkeleton />
    </header>
    <SongBodySkeleton />
  </PageShell>
);

export const ChordChartEditorPageSkeleton = () => (
  <PageShell layout="fill" label="Loading chord chart" busy>
    <div className="flex shrink-0 items-center gap-3">
      <Skeleton variant="text" className="h-5 w-48" />
      <Skeleton variant="control" className="ml-auto h-8 w-20 max-md:hidden" />
    </div>
    <div className="flex flex-col items-center">
      <Skeleton
        variant="control"
        className="aspect-[8.5/11] w-full max-w-[52rem]"
      />
    </div>
  </PageShell>
);
