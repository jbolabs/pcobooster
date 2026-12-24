import { createFileRoute } from "@tanstack/react-router";

import { WeeksPage } from "@/components/schedule/weeks-page";
import { WeeksPageSkeleton } from "@/components/schedule/weeks-skeletons";

const WeeksRoute = () => {
  const { serviceTypeId } = Route.useParams();
  return <WeeksPage key={serviceTypeId} serviceTypeId={serviceTypeId} />;
};

/** One service type's coming weeks, side by side. */
export const Route = createFileRoute("/_app/services/$serviceTypeId/")({
  // Route checks run on the server; the page renders from browser caches.
  ssr: "data-only",
  head: () => ({ meta: [{ title: "Weeks · pcobooster.com" }] }),
  pendingComponent: WeeksPageSkeleton,
  component: WeeksRoute,
});
