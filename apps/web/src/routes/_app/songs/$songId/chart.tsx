import { createFileRoute } from "@tanstack/react-router";

import { ChordChartEditorPage } from "@/components/songs/chord-chart-editor-page";
import { ChordChartEditorPageSkeleton } from "@/components/songs/songs-skeletons";
import { pageTitle } from "@/lib/page-title";

const SongChartRoute = () => {
  const { songId } = Route.useParams();
  const search = Route.useSearch();
  return <ChordChartEditorPage songId={songId} search={search} />;
};

export const Route = createFileRoute("/_app/songs/$songId/chart")({
  ssr: "data-only",
  head: () => ({ meta: [{ title: pageTitle("Chart") }] }),
  pendingComponent: ChordChartEditorPageSkeleton,
  component: SongChartRoute,
});
