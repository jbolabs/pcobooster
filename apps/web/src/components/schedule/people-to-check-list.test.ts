import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { createElement } from "react";
import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LineupPeople } from "@/components/schedule/people-to-check-list";
import type { RosterConflicts } from "@/hooks/use-roster-conflicts";
import type { PeopleToCheck } from "@/lib/route-search";

const render = async (show: PeopleToCheck, conflicts: RosterConflicts) => {
  const list: ComponentProps<typeof LineupPeople> = {
    plan: { serviceTypeId: "service-1", planId: "plan-1", dateKey: null },
    groups: [],
    isLoading: false,
    conflicts,
    children: "Everyone",
  };
  const rootRoute = createRootRoute();
  const appRoute = createRoute({ getParentRoute: () => rootRoute, id: "_app" });
  const planRoute = createRoute({
    getParentRoute: () => appRoute,
    path: "/services/$serviceTypeId/plans/$planId/$view",
    component: () => createElement(LineupPeople, list),
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([appRoute.addChildren([planRoute])]),
    history: createMemoryHistory({
      initialEntries: [`/services/service-1/plans/plan-1/lineup?show=${show}`],
    }),
  });
  await router.load();
  return renderToStaticMarkup(createElement(RouterProvider, { router }));
};

const failed: RosterConflicts = {
  byPersonId: new Map(),
  status: "failed",
  failure: {
    error: new Error("Planning Center request failed."),
    retrying: false,
    handleRetry: vi.fn<() => void>(),
  },
};

describe("lineup with only the people to chase", () => {
  it("offers another try when nobody could be checked", async () => {
    const page = await render("conflicts", failed);
    expect(page).toContain("Couldn’t check who can make it");
    expect(page).toContain("Try again");
  });

  it("says everyone can make it only once the check got through", async () => {
    const page = await render("conflicts", {
      ...failed,
      status: "checked",
      failure: null,
    });
    expect(page).toContain("Everyone can make it");
    expect(page).not.toContain("Try again");
  });

  it("leaves the check out of the list of unanswered people", async () => {
    const page = await render("unanswered", failed);
    expect(page).toContain("Everyone has responded");
    expect(page).not.toContain("Couldn’t check");
  });
});
