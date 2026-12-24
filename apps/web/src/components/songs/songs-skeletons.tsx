import { useSearch } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { PageShell } from "@/components/page-shell";
import { SongPageHeaderSkeleton } from "@/components/songs/song-page-header";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ItemList } from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { parseSongsView } from "@/lib/recent-sets";

export const SongRowsSkeleton = ({ rows }: { rows: number }) => (
  <output className="block shrink-0" aria-busy aria-label="Loading songs">
    <ItemList>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-3 px-3 py-2.5">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Skeleton variant="text" className="h-3.5 w-48 max-w-full" />
            <Skeleton variant="text" className="h-3 w-32 max-w-full" />
          </div>
          <Skeleton variant="text" className="h-3 w-20 max-sm:hidden" />
        </div>
      ))}
    </ItemList>
  </output>
);

export const SongsTitle = () => (
  <h1 className="text-xl font-semibold tracking-tight max-md:sr-only md:text-2xl">
    Songs
  </h1>
);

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

export const SETS_GRID =
  "grid grid-cols-1 gap-x-10 gap-y-8 @xl:grid-cols-2 @4xl:grid-cols-3";

/** Recent sets before its plans load: a grid of dated sets. */
export const RecentSetsSkeleton = () => (
  <div className="flex flex-col gap-4 pt-2">
    <Skeleton variant="text" className="h-4 w-20" />
    <div className={SETS_GRID}>
      {["a", "b", "c", "d", "e", "f"].map((set) => (
        <div key={set} className="flex min-w-0 flex-col gap-1.5">
          <Skeleton variant="text" className="my-1 h-4 w-24" />
          <SetSongsSkeleton />
        </div>
      ))}
    </div>
  </div>
);

const LibrarySkeleton = () => (
  <>
    <div className="grid grid-cols-2 gap-2 md:grid-cols-[minmax(0,1fr)_11rem_10rem]">
      <Skeleton
        variant="round"
        className="h-9 max-md:col-span-2 pointer-coarse:h-11"
      />
      <Skeleton variant="round" className="h-9 pointer-coarse:h-11" />
      <Skeleton variant="round" className="h-9 pointer-coarse:h-11" />
    </div>
    <SongRowsSkeleton rows={10} />
  </>
);

export const SongsPageSkeleton = () => {
  const view = useSearch({
    strict: false,
    select: (search) => parseSongsView(search.view),
  });
  return (
    <PageShell label="Loading songs" busy>
      <header className="flex items-center justify-between gap-3">
        <SongsTitle />
        <div className="flex items-center gap-2 max-md:w-full max-md:justify-between">
          <Skeleton variant="round" className="h-8 w-44 max-md:h-10" />
          <Skeleton variant="round" className="h-8 w-24" />
        </div>
      </header>
      {view === "sets" ? <RecentSetsSkeleton /> : <LibrarySkeleton />}
    </PageShell>
  );
};

/** A person's page layout: the working column, then a rail of facts beside it. */
export const SongPageLayout = ({
  main,
  rail,
}: {
  main: ReactNode;
  rail: ReactNode;
}) => (
  <div className="grid grid-cols-1 items-start gap-3 @5xl:grid-cols-[minmax(0,1fr)_20rem]">
    <section className="flex min-w-0 flex-col gap-3">{main}</section>
    <aside className="flex min-w-0 flex-col gap-3">{rail}</aside>
  </div>
);

const STAT_SKELETONS = ["key", "tempo", "meter", "length"];

const CardSkeleton = ({ rows }: { rows: number }) => (
  <Card size="sm">
    <CardHeader>
      <Skeleton variant="text" className="h-4 w-24" />
    </CardHeader>
    <CardContent>
      <div className="flex flex-col gap-3">
        {Array.from({ length: rows }, (_, row) => (
          <Skeleton key={row} variant="text" className="h-3.5 w-full" />
        ))}
      </div>
    </CardContent>
  </Card>
);

/** The arrangement's numbers, files, and schedule, beside its rotation and sequence. */
export const SongBodySkeleton = () => (
  <SongPageLayout
    main={
      <>
        <output
          className="grid grid-cols-2 gap-2 @3xl:grid-cols-4"
          aria-busy
          aria-label="Loading arrangement"
        >
          {STAT_SKELETONS.map((stat) => (
            <div
              key={stat}
              className="border-border/40 rounded-lg border px-3 py-2"
            >
              <Skeleton variant="text" className="h-3 w-12" />
              <Skeleton variant="text" className="mt-2 h-4 w-16" />
            </div>
          ))}
        </output>
        <CardSkeleton rows={3} />
        <CardSkeleton rows={4} />
      </>
    }
    rail={
      <>
        <CardSkeleton rows={3} />
        <CardSkeleton rows={2} />
      </>
    }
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
