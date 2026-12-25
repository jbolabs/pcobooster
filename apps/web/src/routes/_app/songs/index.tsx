import { createFileRoute } from "@tanstack/react-router";

import { RecentSetsPage } from "@/components/songs/recent-sets-page";
import { RotationPage } from "@/components/songs/rotation-page";
import { SongsPage } from "@/components/songs/songs-page";
import { SongsPageSkeleton } from "@/components/songs/songs-skeletons";
import { featureGuard } from "@/lib/features";
import { pageTitle } from "@/lib/page-title";
import { songsSearchSchema } from "@/lib/route-search";
import {
  parseSongLibraryFilter,
  parseSongLibrarySort,
} from "@/lib/songs-index";
import { parseSongsView } from "@/lib/songs-view";

const SongsRoute = () => {
  const { view, type, show, sort } = Route.useSearch();
  const songsView = parseSongsView(view);
  if (songsView === "sets") {
    return <RecentSetsPage type={type} />;
  }
  if (songsView === "rotation") {
    return <RotationPage type={type} />;
  }
  return (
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
