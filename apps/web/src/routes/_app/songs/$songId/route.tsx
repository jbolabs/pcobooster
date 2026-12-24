import { createFileRoute } from "@tanstack/react-router";

import { featureGuard } from "@/lib/features";
import { songSearchSchema } from "@/lib/route-search";

/**
 * A song's page and its chart share the arrangement and key in the search. This layout
 * renders on the server so each child's own skeleton is in the first HTML.
 */
export const Route = createFileRoute("/_app/songs/$songId")({
  validateSearch: songSearchSchema,
  beforeLoad: featureGuard("chordCharts"),
});
