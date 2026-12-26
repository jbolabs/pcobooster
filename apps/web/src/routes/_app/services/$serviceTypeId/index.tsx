import { createFileRoute } from "@tanstack/react-router";

import { WeeksPage } from "@/components/schedule/weeks-page";
import { WeeksPageSkeleton } from "@/components/schedule/weeks-skeletons";
import { pageTitle } from "@/lib/page-title";
import { weeksSearchSchema } from "@/lib/route-search";
import { parseWeeksView } from "@/lib/weeks-view";

const WeeksRoute = () => {
  const { serviceTypeId } = Route.useParams();
  const { view, from } = Route.useSearch();
  return (
    <WeeksPage
      key={serviceTypeId}
      serviceTypeId={serviceTypeId}
      view={parseWeeksView(view)}
      from={from}
    />
  );
};

/** One service type's coming weeks, side by side. */
export const Route = createFileRoute("/_app/services/$serviceTypeId/")({
  validateSearch: weeksSearchSchema,
  // Route checks run on the server; the page renders from browser caches.
  ssr: "data-only",
  head: () => ({ meta: [{ title: pageTitle("Weeks") }] }),
  pendingComponent: WeeksPageSkeleton,
  component: WeeksRoute,
});
