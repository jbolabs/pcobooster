import { createFileRoute } from "@tanstack/react-router";

import { RecentSetsPage } from "@/components/songs/recent-sets-page";
import { SongsPage } from "@/components/songs/songs-page";
import { SongsPageSkeleton } from "@/components/songs/songs-skeletons";
import { featureGuard } from "@/lib/features";
import { pageTitle } from "@/lib/page-title";
import { parseSongsView } from "@/lib/recent-sets";
import { songsSearchSchema } from "@/lib/route-search";
import {
  parseSongLibraryFilter,
  parseSongLibrarySort,
} from "@/lib/songs-index";

const SongsRoute = () => {
  const { view, type, show, sort } = Route.useSearch();
  return parseSongsView(view) === "sets" ? (
    <RecentSetsPage type={type} />
  ) : (
    <SongsPage
      show={parseSongLibraryFilter(show)}
      sort={parseSongLibrarySort(sort)}
    />
  );
};

export const Route = createFileRoute("/_app/songs/")({
  validateSearch: songsSearchSchema,
  // Route checks run on the server; the page renders from browser caches.
  ssr: "data-only",
  beforeLoad: featureGuard("chordCharts"),
  head: () => ({ meta: [{ title: pageTitle("Songs") }] }),
  pendingComponent: SongsPageSkeleton,
  component: SongsRoute,
});
