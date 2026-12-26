import { createFileRoute } from "@tanstack/react-router";

import { LedTeamsWeeksPage } from "@/components/schedule/led-teams-weeks-page";
import { WeeksPageSkeleton } from "@/components/schedule/weeks-skeletons";
import { pageTitle } from "@/lib/page-title";
import { weeksSearchSchema } from "@/lib/route-search";
import { parseWeeksView } from "@/lib/weeks-view";

const LedTeamsWeeksRoute = () => {
  const { view } = Route.useSearch();
  return <LedTeamsWeeksPage view={parseWeeksView(view)} />;
};

/** The coming weeks of the teams a person leads, in every service type. */
export const Route = createFileRoute("/_app/services/teams-i-lead")({
  validateSearch: weeksSearchSchema,
  // Route checks run on the server; the page renders from browser caches.
  ssr: "data-only",
  head: () => ({ meta: [{ title: pageTitle("Weeks") }] }),
  pendingComponent: WeeksPageSkeleton,
  component: LedTeamsWeeksRoute,
});
