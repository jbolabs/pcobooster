// @vitest-environment happy-dom
import { setTimeout } from "node:timers/promises";

import { createMemoryHistory } from "@tanstack/react-router";
import type { RouterHistory } from "@tanstack/react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { keepPlaceOnReload } from "@/lib/place-after-reload";

/** A few frames, in which the page would have moved. */
const FRAMES_MS = 60;

const showPage = () => {
  document.body.innerHTML = "<div data-page-scroll></div>";
};

const place = () => document.querySelector("[data-page-scroll]")?.scrollTop;

/** Scrolls the page and reloads it, up to the point where its data is still on its way. */
const reloadScrolledTo = (top: number, history: RouterHistory) => {
  showPage();
  document.querySelector("[data-page-scroll]")?.scrollTo({ top });
  keepPlaceOnReload(history);
  window.dispatchEvent(new Event("pagehide"));
  document.body.innerHTML = "";
  keepPlaceOnReload(history);
};

describe(keepPlaceOnReload, () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("scrolls back once the page has loaded", async () => {
    reloadScrolledTo(430, createMemoryHistory());
    showPage();
    await vi.waitFor(() => {
      expect(place()).toBe(430);
    });
  });

  it("leaves the page alone once the person moves it", async () => {
    reloadScrolledTo(430, createMemoryHistory());
    window.dispatchEvent(new Event("wheel"));
    showPage();
    await setTimeout(FRAMES_MS);
    expect(place()).toBe(0);
  });

  it("opens another page at its top", async () => {
    const history = createMemoryHistory();
    reloadScrolledTo(430, history);
    history.push("/songs");
    showPage();
    await setTimeout(FRAMES_MS);
    expect(place()).toBe(0);
  });
});
