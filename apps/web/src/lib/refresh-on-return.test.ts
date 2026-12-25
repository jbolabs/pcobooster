import {
  focusManager,
  MutationObserver,
  QueryClient,
  QueryObserver,
} from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { refreshOnReturn } from "@/lib/refresh-on-return";

const OPENED_AT = new Date("2026-11-03T18:00:00Z");
const queryKey = ["plan-items", "501", "30101"];

const stubFocusedElement = (tag: "body" | "input") => {
  vi.stubGlobal("document", {
    activeElement: {
      matches: (selector: string) => selector.split(", ").includes(tag),
    },
  });
};

/** A page that opened showing the key of G, on a plan since moved to A. */
const openPage = () => {
  const queryClient = new QueryClient();
  queryClient.setQueryData(queryKey, "G");
  const observer = new QueryObserver(queryClient, {
    queryKey,
    queryFn: () => "A",
    // The team list is kept this long, and must still be read again.
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: refreshOnReturn(queryClient),
  });
  queryClient.mount();
  const close = observer.subscribe(vi.fn<() => void>());
  return {
    queryClient,
    close: () => {
      close();
      queryClient.unmount();
    },
    shownAfterAway: async (seconds: number) => {
      focusManager.setFocused(false);
      await vi.advanceTimersByTimeAsync(seconds * 1000);
      focusManager.setFocused(true);
      await vi.advanceTimersByTimeAsync(100);
      return queryClient.getQueryData(queryKey);
    },
  };
};

describe(refreshOnReturn, () => {
  let page: ReturnType<typeof openPage>;

  beforeEach(() => {
    vi.useFakeTimers({ now: OPENED_AT });
    stubFocusedElement("body");
    page = openPage();
  });

  afterEach(() => {
    page.close();
    focusManager.setFocused(undefined);
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("shows what changed while someone was away for more than a minute", async () => {
    await expect(page.shownAfterAway(61)).resolves.toBe("A");
  });

  it("reads nothing again after a glance at another tab", async () => {
    await expect(page.shownAfterAway(30)).resolves.toBe("G");
  });

  it("leaves the page alone while someone is typing", async () => {
    stubFocusedElement("input");
    await expect(page.shownAfterAway(61)).resolves.toBe("G");
  });

  it("leaves the page alone while a change is being saved", async () => {
    const saved = Promise.withResolvers<string>();
    const saving = new MutationObserver(page.queryClient, {
      mutationFn: async () => await saved.promise,
    }).mutate();
    await expect(page.shownAfterAway(61)).resolves.toBe("G");
    saved.resolve("saved");
    await expect(saving).resolves.toBe("saved");
  });
});
