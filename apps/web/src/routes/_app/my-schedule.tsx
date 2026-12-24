import { createFileRoute } from "@tanstack/react-router";

import {
  MySchedulePage,
  MySchedulePageSkeleton,
} from "@/components/my-schedule/my-schedule-page";

export const Route = createFileRoute("/_app/my-schedule")({
  // Route checks run on the server; the page renders from browser caches.
  ssr: "data-only",
  head: () => ({ meta: [{ title: "My schedule · pcobooster.com" }] }),
  pendingComponent: MySchedulePageSkeleton,
  component: MySchedulePage,
});
