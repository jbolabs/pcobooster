import { setTimeout } from "node:timers/promises";

// @vitest-environment happy-dom
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { SavesFieldOnLeave } from "@/components/saves-field-on-leave";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const settle = async () => {
  await act(async () => {
    await setTimeout(50);
  });
};

/** A page whose one field saves on blur, with someone typing "Band in at verse 2" in it. */
const typeOnPlanPage = async () => {
  const saved: string[] = [];
  const rootRoute = createRootRoute({
    component: () => [
      createElement(SavesFieldOnLeave, { key: "leave" }),
      createElement(Outlet, { key: "page" }),
    ],
  });
  const history = createMemoryHistory({ initialEntries: ["/songs", "/plan"] });
  const router = createRouter({
    history,
    routeTree: rootRoute.addChildren([
      createRoute({ getParentRoute: () => rootRoute, path: "/songs" }),
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/plan",
        component: () =>
          createElement("textarea", {
            onBlur: ({ target }) => {
              if (target instanceof HTMLTextAreaElement) {
                saved.push(target.value);
              }
            },
          }),
      }),
    ]),
  });
  const container = document.createElement("div");
  document.body.append(container);
  act(() => {
    createRoot(container).render(createElement(RouterProvider, { router }));
  });
  await settle();
  const field = container.querySelector("textarea");
  if (field === null) {
    throw new Error("The plan page has no field");
  }
  field.focus();
  field.value = "Band in at verse 2";
  return { history, saved };
};

describe(SavesFieldOnLeave, () => {
  it("saves the field being typed in when Back leaves the page", async () => {
    const { history, saved } = await typeOnPlanPage();
    history.back();
    await settle();
    expect(saved).toStrictEqual(["Band in at verse 2"]);
  });

  it("saves it when the tab closes or reloads", async () => {
    const { saved } = await typeOnPlanPage();
    act(() => {
      window.dispatchEvent(new Event("pagehide"));
    });
    expect(saved).toStrictEqual(["Band in at verse 2"]);
  });

  it("leaves it alone while only the page's search changes", async () => {
    const { history, saved } = await typeOnPlanPage();
    history.push("/plan?q=grace");
    await settle();
    expect(saved).toHaveLength(0);
    history.back();
    history.back();
    await settle();
    expect(saved).toStrictEqual(["Band in at verse 2"]);
  });
});
