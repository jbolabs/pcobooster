import { createFileRoute } from "@tanstack/react-router";

import { MySchedulePage } from "@/components/my-schedule/my-schedule-page";
import { MySchedulePageSkeleton } from "@/components/my-schedule/my-schedule-skeletons";
import { pageTitle } from "@/lib/page-title";

export const Route = createFileRoute("/_app/my-schedule")({
  // Route checks run on the server; the page renders from browser caches.
  ssr: "data-only",
  head: () => ({ meta: [{ title: pageTitle("My schedule") }] }),
  pendingComponent: MySchedulePageSkeleton,
  component: MySchedulePage,
});
