import { setTimeout } from "node:timers/promises";

// @vitest-environment happy-dom
import {
  Outlet,
  RouterProvider,
  createBrowserHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { BackClosesLayer } from "@/components/back-closes-layer";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const settle = async () => {
  await act(async () => {
    await setTimeout(50);
  });
};

const renderSongsPage = async () => {
  const rootRoute = createRootRoute({
    component: () => [
      createElement(BackClosesLayer, { key: "back" }),
      createElement(Outlet, { key: "page" }),
    ],
  });
  window.history.pushState(null, "", "/people");
  const history = createBrowserHistory();
  const router = createRouter({
    history,
    routeTree: rootRoute.addChildren([
      createRoute({ getParentRoute: () => rootRoute, path: "/people" }),
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/songs",
        component: () =>
          createElement(
            Dialog,
            null,
            createElement(DialogTrigger, null, "Add song"),
            createElement(
              DialogContent,
              null,
              createElement(DialogTitle, null, "New song")
            )
          ),
      }),
    ]),
  });
  const container = document.createElement("div");
  document.body.append(container);
  act(() => {
    createRoot(container).render(createElement(RouterProvider, { router }));
  });
  await settle();
  history.push("/songs");
  await settle();
  return { history, router, container };
};

const shown = () => document.querySelector('[role="dialog"]')?.textContent;

describe(BackClosesLayer, () => {
  it("closes an open dialog on Back, then goes back on the next one", async () => {
    const { history, router, container } = await renderSongsPage();
    container.querySelector("button")?.click();
    await settle();
    expect(shown()).toContain("New song");

    history.back();
    await settle();
    expect(shown()).toBeUndefined();
    expect(router.state.location.pathname).toBe("/songs");

    history.back();
    await settle();
    expect(router.state.location.pathname).toBe("/people");
  });
});
