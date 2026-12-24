import { createFileRoute } from "@tanstack/react-router";

import { LivePage } from "@/components/live/live-page";
import { LiveScreenSkeleton } from "@/components/live/live-screen";
import { pageTitle } from "@/lib/page-title";

const LiveRoute = () => {
  const { serviceTypeId, planId } = Route.useParams();
  return <LivePage serviceTypeId={serviceTypeId} planId={planId} />;
};

/** Outside the app shell: it fills the screen, and stays put on a reload or from a bookmark. */
export const Route = createFileRoute(
  "/services/$serviceTypeId/plans/$planId/live"
)({
  ssr: "data-only",
  head: () => ({ meta: [{ title: pageTitle("Live") }] }),
  headers: () => ({ "Cache-Control": "private, no-store" }),
  pendingComponent: LiveScreenSkeleton,
  component: LiveRoute,
});
