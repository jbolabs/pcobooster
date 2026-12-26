import { makeProductClient } from "@pcobooster/client/product-client";
import { createRequestScheduler } from "@pcobooster/client/request-scheduler";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import {
  persistSavedSets,
  restoringSavedSets,
} from "../../app-shell/saved-set-storage";
import { makeFixtureFetch } from "../../harness/fixture-transport";
import { makeMemoryPreviewStore } from "../../harness/testing/memory-preview-store";
import { planFileRead } from "../plan/files/reads";
import { planReads } from "../plan/reads";
import { guardPreviewStore } from "../songs/preview-store";
import { songsReads } from "../songs/reads";
import {
  removeSavedSet,
  savedSetState,
  savedSetsQuery,
  saveSet,
} from "./saved-sets";

const ids = { serviceTypeId: "1101", planId: "881261004" };
const scope = "user:A:acct-a:id-a";
const CACHE_KEY = "cache|saved";
const now = new Date("2026-06-01T12:00:00Z");
const DAY_MS = 86_400_000;

const setup = (options: Parameters<typeof makeMemoryPreviewStore>[0] = {}) => {
  const context = {
    scope,
    scheduler: createRequestScheduler({ quietMs: 0 }),
    client: makeProductClient({
      url: "https://fixtures.invalid",
      client: "expo",
      fetch: makeFixtureFetch({ latencyMs: 0 }),
    }),
  };
  const memory = makeMemoryPreviewStore(options);
  const previews = guardPreviewStore(memory.store);
  const cache = new QueryClient();
  const disk = new Map<string, string>();
  const storage = {
    getItem: async (key: string) =>
      await Promise.resolve(disk.get(key) ?? null),
    setItem: async (key: string, value: string) => {
      await Promise.resolve(disk.set(key, value));
    },
    removeItem: async (key: string) => {
      await Promise.resolve(disk.delete(key));
    },
  };
  const persist = async () => {
    await persistSavedSets(cache, scope, storage, CACHE_KEY, {
      buster: "1.0",
      now: now.getTime(),
    });
  };
  const save = async () =>
    await saveSet({
      context,
      cache,
      previews: previews.files,
      ids,
      now,
      persist,
    });
  return { context, memory, previews, cache, storage, persist, save };
};

describe("saving a set for offline use", () => {
  it("restores the plan's charts and recording after an app update dropped the ordinary cache", async () => {
    const { context, cache, previews, storage, save } = setup();
    await expect(save()).resolves.toBe(0);
    expect(savedSetState(cache, scope, previews.files, ids)).toBe("saved");

    const restored = await restoringSavedSets(
      {
        persistClient: () => {
          throw new Error("Restoring never writes");
        },
        restoreClient: async () =>
          await Promise.resolve({
            buster: "1.0",
            timestamp: now.getTime() - 30 * DAY_MS,
            clientState: { mutations: [], queries: [] },
          }),
        removeClient: () => {
          throw new Error("Restoring never removes");
        },
      },
      storage,
      CACHE_KEY,
      () => ({ buster: "2.0", now: now.getTime() })
    ).restoreClient();
    expect(restored?.buster).toBe("2.0");
    const read = (key: readonly unknown[]) =>
      restored?.clientState.queries.find(
        (query) => JSON.stringify(query.queryKey) === JSON.stringify(key)
      )?.state.data;
    expect(read(songsReads.chart(context, "5501").queryKey)).toMatchObject({
      song: { id: "5501" },
    });
    expect(read(planReads.plan(context, ids).queryKey)).toMatchObject({
      id: "881261004",
    });
  });

  it("opens a saved recording from the device", async () => {
    const { context, cache, previews, save } = setup();
    await save();
    const [set] = cache.getQueryData(savedSetsQuery(scope).queryKey) ?? [];
    const recording = set?.files.find((file) => file.id === "88001");
    if (recording === undefined) {
      throw new Error("The fixture plan's recording was not saved");
    }
    const opened = await cache.query(
      planFileRead(context, previews.files, ids, recording)
    );
    expect(opened.kind).toBe("audio");
    expect(opened.uri).toMatch(/^file:.*\/saved-.*\/Morning Light\.wav$/u);
  });

  it("asks to be saved again when the system clears a recording", async () => {
    const { cache, memory, previews, save } = setup();
    await save();
    for (const uri of memory.saved.keys()) {
      memory.evict(uri);
    }
    expect(savedSetState(cache, scope, previews.files, ids)).toBe("changed");
    await save();
    expect(savedSetState(cache, scope, previews.files, ids)).toBe("saved");
  });

  it("removes the recordings with the set", async () => {
    const { cache, memory, previews, persist, save } = setup();
    await save();
    expect(memory.saved.size).toBeGreaterThan(0);
    await removeSavedSet({
      scope,
      cache,
      previews: previews.files,
      planId: ids.planId,
      persist,
    });
    expect(memory.saved.size).toBe(0);
    expect(savedSetState(cache, scope, previews.files, ids)).toBe("none");
  });

  it("leaves no recording behind when the person signs out midway", async () => {
    const clearing = { run: () => {} };
    const { memory, previews, save } = setup({
      beforeSave: async () => {
        await Promise.resolve();
        clearing.run();
      },
    });
    clearing.run = previews.clear;
    await expect(save()).resolves.toBeGreaterThan(0);
    expect(memory.saved.size).toBe(0);
  });
});
