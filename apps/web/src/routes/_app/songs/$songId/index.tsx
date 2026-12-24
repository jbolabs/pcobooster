import { createFileRoute } from "@tanstack/react-router";

import { SongPage } from "@/components/songs/song-page";
import { SongPageSkeleton } from "@/components/songs/songs-skeletons";

const SongRoute = () => {
  const { songId } = Route.useParams();
  const search = Route.useSearch();
  return <SongPage songId={songId} search={search} />;
};

export const Route = createFileRoute("/_app/songs/$songId/")({
  ssr: "data-only",
  head: () => ({ meta: [{ title: "Song · pcobooster.com" }] }),
  pendingComponent: SongPageSkeleton,
  component: SongRoute,
});
