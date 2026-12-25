import { createRequestScheduler } from "@pcobooster/client/request-scheduler";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
} from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { loadPagesAhead } from "@/lib/ready-pages";

const openApp = () => {
  const loaded: string[] = [];
  const root = createRootRoute();
  const shell = createRoute({ getParentRoute: () => root, id: "_app" });
  const page = (parent: typeof root | typeof shell, path: string) =>
    createRoute({
      getParentRoute: () => parent,
      path,
      component: lazyRouteComponent(async () => {
        loaded.push(path);
        return await Promise.resolve({ default: () => null });
      }),
    });
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/songs"] }),
    routeTree: root.addChildren([
      shell.addChildren([page(shell, "/songs"), page(shell, "/people")]),
      page(root, "/services/$serviceTypeId/plans/$planId/live"),
      page(root, "/terms"),
    ]),
  });
  return { loaded, router };
};

describe(loadPagesAhead, () => {
  it("loads every page of the product, and no public one", async () => {
    const { loaded, router } = openApp();
    await loadPagesAhead(
      router,
      createRequestScheduler({ quietMs: 0 }),
      new AbortController().signal
    );
    expect(loaded).toStrictEqual([
      "/songs",
      "/people",
      "/services/$serviceTypeId/plans/$planId/live",
    ]);
  });

  it("waits for what the person is waiting on", async () => {
    const { loaded, router } = openApp();
    const scheduler = createRequestScheduler({ quietMs: 0 });
    const answer = Promise.withResolvers<string>();
    const call = scheduler.track("interactive", async () => {
      const text = await answer.promise;
      return `${text} before ${String(loaded.length)} pages`;
    });
    const ahead = loadPagesAhead(
      router,
      scheduler,
      new AbortController().signal
    );
    answer.resolve("answered");
    await expect(call).resolves.toBe("answered before 0 pages");
    await ahead;
    expect(loaded).toHaveLength(3);
  });
});
