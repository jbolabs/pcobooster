import { createFileRoute } from "@tanstack/react-router";

import { PersonDetailPage } from "@/components/people/person-detail-page";
import { PersonDetailPageSkeleton } from "@/components/people/person-skeletons";
import { featureGuard } from "@/lib/features";
import { pageTitle } from "@/lib/page-title";
import { personSearchSchema } from "@/lib/route-search";

const PersonRoute = () => {
  const { personId } = Route.useParams();
  const { month } = Route.useSearch();
  return <PersonDetailPage personId={personId} month={month ?? null} />;
};

export const Route = createFileRoute("/_app/people/$personId")({
  validateSearch: personSearchSchema,
  ssr: "data-only",
  beforeLoad: featureGuard("people"),
  head: () => ({ meta: [{ title: pageTitle("Person") }] }),
  pendingComponent: PersonDetailPageSkeleton,
  component: PersonRoute,
});
