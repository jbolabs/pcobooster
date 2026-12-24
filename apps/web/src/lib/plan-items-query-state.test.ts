import { RateLimited } from "@pcobooster/contracts/faults/rate-limited";
import {
  applyPlanItemDraft,
  createOptimisticBasicPlanItem,
  createOptimisticSongPlanItem,
  insertPlanItem,
  nextPlanItemSequence,
  planItemDraftChangesItem,
  planItemsHaveSameOrder,
  removePlanItem,
  replacePlanItemById,
  reorderPlanItems,
  shiftPlanItem,
} from "@pcobooster/planning-center-models/plan-item-order";
import type {
  PlanItem,
  SongOptionSet,
} from "@pcobooster/planning-center-models/types";
import {
  InfiniteQueryObserver,
  MutationObserver,
  QueryClient,
  QueryObserver,
} from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import { savedPlanItems } from "@/lib/plan-cache";
import {
  applyPlanItemsOptimisticUpdate,
  attemptedPlanItemChange,
  changedPlanItem,
  collectPlanSongOptionPrefetchIds,
  failedPlanItemsChange,
  PLAN_ITEMS_MUTATION_RECONCILE_DELAY_MS,
  restorePlanItemsSnapshot,
  settlePlanItemsQuery,
} from "@/lib/plan-items-query-state";
import {
  readCachedSongOptions,
  writeCachedSongOptions,
} from "@/lib/song-options-cache";
import {
  readCachedSongSearch,
  writeCachedSongSearch,
} from "@/lib/song-search-cache";

const createItem = (id: string, sequence: number): PlanItem => ({
  id,
  title: `Item ${sequence}`,
  itemType: "item",
  sequence,
  servicePosition: "during",
  length: null,
  description: "",
  htmlDetails: "",
  customArrangementSequence: [],
  song: null,
  arrangement: null,
  key: null,
  layout: null,
});

const createSongItem = (
  id: string,
  sequence: number,
  songId: string
): PlanItem => ({
  ...createItem(id, sequence),
  itemType: "song",
  song: {
    id: songId,
    title: `Song ${songId}`,
    author: "",
    themes: "",
    lastScheduledAt: null,
  },
});

const songOptions = (): SongOptionSet => ({
  song: {
    id: "song-1",
    title: "Build My Life",
    author: "Pat Barrett",
    themes: "Worship",
    hidden: false,
    lastScheduledAt: new Date("2026-05-17T16:00:00.000Z"),
  },
  arrangements: [],
  layouts: [],
  currentLayout: null,
  suggestedArrangementId: null,
  suggestedKeyId: null,
  suggestedLayoutId: null,
  layoutMode: "unavailable",
});

const installLocalStorageMock = () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      get length() {
        return storage.size;
      },
      getItem: (key: string) => storage.get(key) ?? null,
      key: (index: number) => [...storage.keys()][index] ?? null,
      removeItem: (key: string) => {
        storage.delete(key);
      },
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
    },
  });
};

describe("plan item query state", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("restores the previous cache snapshot after an optimistic reorder rollback", () => {
    const queryClient = new QueryClient();
    const queryKey = ["plan-items", "service-1", "plan-1"] as const;
    const items = [createItem("item-1", 1), createItem("item-2", 2)];

    queryClient.setQueryData(queryKey, items);

    const snapshot = applyPlanItemsOptimisticUpdate(
      queryClient,
      queryKey,
      (current) => reorderPlanItems(current, "item-2", "item-1")
    );

    expect(
      queryClient.getQueryData<PlanItem[]>(queryKey)?.map((item) => item.id)
    ).toStrictEqual(["item-2", "item-1"]);

    restorePlanItemsSnapshot(queryClient, queryKey, snapshot);

    expect(
      queryClient.getQueryData<PlanItem[]>(queryKey)?.map((item) => item.id)
    ).toStrictEqual(["item-1", "item-2"]);
  });

  it("does not replace a confirmed earlier addition with its temporary row when a later add fails", () => {
    const queryClient = new QueryClient();
    const queryKey = ["plan-items", "service-1", "plan-1"] as const;
    queryClient.setQueryData(queryKey, [
      createItem("opening", 1),
      createItem("temp-a", 2),
    ]);
    const failedAdd = applyPlanItemsOptimisticUpdate(
      queryClient,
      queryKey,
      (current) => insertPlanItem(current, createItem("temp-b", 3))
    );
    queryClient.setQueryData<PlanItem[]>(queryKey, (current = []) =>
      replacePlanItemById(current, "temp-a", createItem("saved-a", 2))
    );
    restorePlanItemsSnapshot(queryClient, queryKey, failedAdd);
    expect(
      queryClient.getQueryData<PlanItem[]>(queryKey)?.map((item) => item.id)
    ).toStrictEqual(["opening", "saved-a"]);
    queryClient.clear();
  });

  it("rolls back only the failed edit while preserving a newer edit on the same song", () => {
    const queryClient = new QueryClient();
    const queryKey = ["plan-items", "service-1", "plan-1"] as const;
    queryClient.setQueryData(queryKey, [createItem("song", 1)]);
    const failedEdit = applyPlanItemsOptimisticUpdate(
      queryClient,
      queryKey,
      (current) =>
        current.map((item) => ({ ...item, description: "Failed notes" }))
    );
    queryClient.setQueryData<PlanItem[]>(queryKey, (current = []) =>
      current.map((item) => ({ ...item, length: 180 }))
    );
    restorePlanItemsSnapshot(queryClient, queryKey, failedEdit);
    expect(queryClient.getQueryData<PlanItem[]>(queryKey)?.[0]).toMatchObject({
      id: "song",
      description: "",
      length: 180,
    });
    queryClient.clear();
  });

  it("removes a failed addition without discarding a later addition", () => {
    const queryClient = new QueryClient();
    const queryKey = ["plan-items", "service-1", "plan-1"] as const;
    queryClient.setQueryData(queryKey, [createItem("opening", 1)]);
    const failedAdd = applyPlanItemsOptimisticUpdate(
      queryClient,
      queryKey,
      (current) => insertPlanItem(current, createItem("failed", 2))
    );
    applyPlanItemsOptimisticUpdate(queryClient, queryKey, (current) =>
      insertPlanItem(current, createItem("later", 3))
    );
    restorePlanItemsSnapshot(queryClient, queryKey, failedAdd);
    expect(
      queryClient
        .getQueryData<PlanItem[]>(queryKey)
        ?.map((item) => ({ id: item.id, sequence: item.sequence }))
    ).toStrictEqual([
      { id: "opening", sequence: 1 },
      { id: "later", sequence: 2 },
    ]);
    queryClient.clear();
  });

  it("does not undo a newer reorder when an older reorder fails", () => {
    const queryClient = new QueryClient();
    const queryKey = ["plan-items", "service-1", "plan-1"] as const;
    queryClient.setQueryData(queryKey, [
      createItem("a", 1),
      createItem("b", 2),
      createItem("c", 3),
    ]);
    const failedReorder = applyPlanItemsOptimisticUpdate(
      queryClient,
      queryKey,
      (current) => reorderPlanItems(current, "c", "a")
    );
    applyPlanItemsOptimisticUpdate(queryClient, queryKey, (current) =>
      reorderPlanItems(current, "b", "c")
    );
    restorePlanItemsSnapshot(queryClient, queryKey, failedReorder);
    expect(
      queryClient.getQueryData<PlanItem[]>(queryKey)?.map((item) => item.id)
    ).toStrictEqual(["b", "c", "a"]);
    queryClient.clear();
  });

  it("does not restore an earlier rejected edit when two overlapping edits both fail", () => {
    const queryClient = new QueryClient();
    const queryKey = ["plan-items", "service-1", "plan-1"] as const;
    queryClient.setQueryData(queryKey, [createItem("song", 1)]);
    const first = applyPlanItemsOptimisticUpdate(
      queryClient,
      queryKey,
      (current) => current.map((item) => ({ ...item, description: "failed-a" }))
    );
    const second = applyPlanItemsOptimisticUpdate(
      queryClient,
      queryKey,
      (current) => current.map((item) => ({ ...item, description: "failed-b" }))
    );
    restorePlanItemsSnapshot(queryClient, queryKey, first);
    expect(
      queryClient.getQueryData<PlanItem[]>(queryKey)?.[0].description
    ).toBe("failed-b");
    restorePlanItemsSnapshot(queryClient, queryKey, second);
    expect(queryClient.getQueryData<PlanItem[]>(queryKey)?.[0]).toMatchObject({
      id: "song",
      description: "",
    });
    queryClient.clear();
  });

  it("renumbers remaining items after an optimistic delete", () => {
    expect(
      removePlanItem(
        [
          createItem("item-1", 1),
          createItem("item-2", 2),
          createItem("item-3", 3),
        ],
        "item-2"
      )
    ).toMatchObject([
      { id: "item-1", sequence: 1 },
      { id: "item-3", sequence: 2 },
    ]);
  });

  it("detects when a proposed reorder keeps the same item order", () => {
    const current = [createItem("item-1", 1), createItem("item-2", 2)];

    expect(
      planItemsHaveSameOrder(current, [
        { ...createItem("item-1", 1), sequence: 10 },
        { ...createItem("item-2", 2), sequence: 11 },
      ])
    ).toBeTruthy();

    expect(
      planItemsHaveSameOrder(current, [
        createItem("item-2", 1),
        createItem("item-1", 2),
      ])
    ).toBeFalsy();
    expect(
      planItemsHaveSameOrder(current, [createItem("item-1", 1)])
    ).toBeFalsy();
  });

  it("collects a bounded unique list of song option prefetch ids", () => {
    expect(
      collectPlanSongOptionPrefetchIds(
        [
          createItem("item-1", 1),
          createSongItem("song-item-1", 2, "song-1"),
          createSongItem("song-item-2", 3, "song-1"),
          createSongItem("song-item-3", 4, "song-2"),
          createSongItem("song-item-4", 5, "song-3"),
        ],
        2
      )
    ).toStrictEqual(["song-1", "song-2"]);

    expect(
      collectPlanSongOptionPrefetchIds(
        [createSongItem("song-item-1", 1, "song-1")],
        0
      )
    ).toStrictEqual([]);
  });

  it("builds optimistic basic and song items at the next sequence", () => {
    const current = [createItem("item-1", 1), createItem("item-2", 2)];
    const nextSequence = nextPlanItemSequence(current);

    expect(
      createOptimisticBasicPlanItem("temp-header", "header", nextSequence)
    ).toMatchObject({
      id: "temp-header",
      title: "New Header",
      itemType: "header",
      sequence: 3,
    });

    expect(
      createOptimisticSongPlanItem(
        "temp-song",
        {
          id: "song-1",
          title: "Grace Alone",
          author: "The Modern Post",
          themes: "Grace",
          hidden: false,
          lastScheduledAt: null,
        },
        nextSequence
      )
    ).toMatchObject({
      id: "temp-song",
      title: "Grace Alone",
      itemType: "song",
      sequence: 3,
      song: {
        id: "song-1",
        title: "Grace Alone",
      },
    });
  });

  it("replaces temporary items with the server item", () => {
    const current = [
      createItem("item-1", 1),
      createOptimisticBasicPlanItem("temp-item", "item", 2),
    ];
    const serverItem = createItem("server-item", 2);

    expect(
      replacePlanItemById(current, "temp-item", serverItem).map(
        (item) => item.id
      )
    ).toStrictEqual(["item-1", "server-item"]);
  });

  it("applies draft fields for immediate edit feedback", () => {
    expect(
      applyPlanItemDraft(
        createItem("item-1", 1),
        {
          title: "Welcome",
          servicePosition: "pre",
          description: "Before service",
        },
        0,
        null,
        null
      )
    ).toMatchObject({
      title: "Welcome",
      servicePosition: "pre",
      length: null,
      description: "Before service",
    });
  });

  it("detects unchanged plan item drafts so saves can skip no-op PATCH requests", () => {
    const item = {
      ...createItem("song-item-1", 1),
      itemType: "song" as const,
      title: "Build My Life",
      song: {
        id: "song-1",
        title: "Build My Life",
        author: "Pat Barrett",
        themes: "",
        lastScheduledAt: null,
      },
      arrangement: {
        id: "arr-1",
        name: "Default",
        sequence: [],
        length: null,
        archivedAt: null,
      },
      key: {
        id: "key-1",
        name: "A",
        startingKey: null,
        endingKey: null,
      },
      servicePosition: "during" as const,
      length: 300,
      description: "Intro",
    };

    expect(
      planItemDraftChangesItem(
        item,
        {
          title: "Ignored for songs",
          servicePosition: "during",
          description: "Intro",
          arrangementId: "arr-1",
          keyId: "key-1",
        },
        300
      )
    ).toBeFalsy();

    expect(
      planItemDraftChangesItem(
        item,
        {
          title: "Ignored for songs",
          servicePosition: "during",
          description: "Intro",
          arrangementId: "arr-1",
          keyId: "key-2",
        },
        300
      )
    ).toBeTruthy();
  });

  it("reconciles an order change without resurrecting unseen song queries", async () => {
    vi.useFakeTimers();
    const queryClient = new QueryClient();
    const queryKey = ["plan-items", "service-1", "plan-1"] as const;
    let songReads = 0;
    const readSong = () => {
      songReads += 1;
      return "C";
    };
    await Promise.all(
      [
        ["song-history", "song-1"],
        ["song-options", "song-1", "service-1"],
      ].map(
        async (key) =>
          await queryClient.query({
            queryKey: key,
            queryFn: readSong,
            staleTime: Infinity,
          })
      )
    );
    let serverTitle = "Opening";
    const observer = new QueryObserver(queryClient, {
      queryKey,
      queryFn: () => serverTitle,
      staleTime: Infinity,
    });
    const stop = observer.subscribe(() => {});
    await observer.refetch();
    serverTitle = "Closing";

    settlePlanItemsQuery(queryClient, queryKey, { kind: "order" });
    settlePlanItemsQuery(queryClient, queryKey, { kind: "order" });

    expect(observer.getCurrentResult().data).toBe("Opening");
    await vi.advanceTimersByTimeAsync(PLAN_ITEMS_MUTATION_RECONCILE_DELAY_MS);
    expect(observer.getCurrentResult().data).toBe("Closing");
    expect(songReads).toBe(2);
    expect(
      queryClient.getQueryData(["song-options", "song-1", "service-1"])
    ).toBe("C");
    expect(queryClient.getQueryState(["song-history", "song-1"])).toMatchObject(
      { isInvalidated: false }
    );
    stop();
    queryClient.clear();
  });

  it("invalidates only the changed song and defers its unseen reads until requested", async () => {
    vi.useFakeTimers();
    const queryClient = new QueryClient();
    let reads = 0;
    const readSong = () => {
      reads += 1;
      return "C";
    };
    await Promise.all(
      ["song-1", "song-2"].map(
        async (id) =>
          await queryClient.query({
            queryKey: ["song-options", id, "service-1"],
            queryFn: readSong,
            staleTime: Infinity,
          })
      )
    );
    settlePlanItemsQuery(queryClient, ["plan-items", "service-1", "plan-1"], {
      kind: "item",
      songIds: ["song-1"],
      filesChanged: true,
    });
    await vi.advanceTimersByTimeAsync(PLAN_ITEMS_MUTATION_RECONCILE_DELAY_MS);
    expect(reads).toBe(2);
    expect(
      queryClient.getQueryState(["song-options", "song-1", "service-1"])
    ).toMatchObject({ isInvalidated: true });
    expect(
      queryClient.getQueryState(["song-options", "song-2", "service-1"])
    ).toMatchObject({ isInvalidated: false });
    expect(
      queryClient.getQueryData(["song-options", "song-1", "service-1"])
    ).toBe("C");
    queryClient.clear();
  });

  it("preserves pending song reconciliation when the last overlapping write is rate limited", async () => {
    vi.useFakeTimers();
    const queryClient = new QueryClient();
    const queryKey = ["plan-items", "service-1", "plan-1"] as const;
    let key = "C";
    const observer = new QueryObserver(queryClient, {
      queryKey: ["song-options", "song-1", "service-1"],
      queryFn: () => key,
      staleTime: Infinity,
    });
    const stop = observer.subscribe(() => {});
    await observer.refetch();
    key = "D";
    settlePlanItemsQuery(queryClient, queryKey, {
      kind: "item",
      songIds: ["song-1"],
      filesChanged: true,
    });
    const error = new RateLimited({
      message: "Wait",
      service: "Planning Center",
      retryAfterSeconds: 20,
    });
    const finish = Promise.withResolvers<undefined>();
    const mutation = new MutationObserver(queryClient, {
      mutationKey: queryKey,
      mutationFn: async () => {
        await finish.promise;
        throw error;
      },
      onSettled: (_data, failure) => {
        if (failure) {
          settlePlanItemsQuery(
            queryClient,
            queryKey,
            failedPlanItemsChange(failure, { kind: "order" })
          );
        }
      },
    });
    const result = mutation.mutate().catch(() => "rejected");
    await vi.advanceTimersByTimeAsync(PLAN_ITEMS_MUTATION_RECONCILE_DELAY_MS);
    expect(observer.getCurrentResult().data).toBe("C");
    finish.resolve();
    await expect(result).resolves.toBe("rejected");
    await vi.advanceTimersByTimeAsync(PLAN_ITEMS_MUTATION_RECONCILE_DELAY_MS);
    expect(observer.getCurrentResult().data).toBe("D");
    stop();
    queryClient.clear();
  });

  it("leaves a rate-limited reorder alone when there is no earlier successful edit", async () => {
    vi.useFakeTimers();
    const queryClient = new QueryClient();
    const queryKey = ["plan-items", "service-1", "plan-1"] as const;
    let reads = 0;
    const observer = new QueryObserver(queryClient, {
      queryKey,
      queryFn: () => {
        reads += 1;
        return reads;
      },
      staleTime: Infinity,
    });
    const stop = observer.subscribe(() => {});
    await observer.refetch();
    settlePlanItemsQuery(
      queryClient,
      queryKey,
      failedPlanItemsChange(
        new RateLimited({ message: "Wait", service: "Planning Center" }),
        { kind: "order" }
      )
    );
    await vi.advanceTimersByTimeAsync(PLAN_ITEMS_MUTATION_RECONCILE_DELAY_MS);
    expect(observer.getCurrentResult().data).toBe(1);
    expect(queryClient.getQueryState(queryKey)).toMatchObject({
      isInvalidated: false,
    });
    stop();
    queryClient.clear();
  });

  it("reconciles targeted files when an arrangement save's response is lost", async () => {
    vi.useFakeTimers();
    const queryClient = new QueryClient();
    const queryKey = ["plan-items", "service-1", "plan-1"] as const;
    let savedFile = "old-arrangement.pdf";
    const observer = new QueryObserver(queryClient, {
      queryKey: ["plan-files", "service-1", "plan-1"],
      queryFn: () => savedFile,
      staleTime: Infinity,
    });
    const stop = observer.subscribe(() => {});
    await observer.refetch();
    queryClient.setQueryData(
      ["song-options", "song-2", "service-1"],
      "Unaffected song"
    );
    const attempted = attemptedPlanItemChange(
      createSongItem("item-1", 1, "song-1"),
      { arrangementId: "new-arrangement", keyId: "" }
    );
    savedFile = "new-arrangement.pdf";
    settlePlanItemsQuery(
      queryClient,
      queryKey,
      failedPlanItemsChange(new Error("Response lost after commit"), attempted)
    );
    expect(
      queryClient.getQueryState(["plan-files", "service-1", "plan-1"])
    ).toMatchObject({ isInvalidated: true });
    await vi.advanceTimersByTimeAsync(PLAN_ITEMS_MUTATION_RECONCILE_DELAY_MS);
    expect(observer.getCurrentResult().data).toBe("new-arrangement.pdf");
    expect(
      queryClient.getQueryState(["song-options", "song-2", "service-1"])
    ).toMatchObject({ isInvalidated: false });
    expect(attempted).toStrictEqual({
      kind: "item",
      songIds: ["song-1"],
      filesChanged: true,
    });
    stop();
    queryClient.clear();
  });

  it("distinguishes text edits from changes to a song's key and files", () => {
    const item = createSongItem("item-1", 1, "song-1");
    expect(
      changedPlanItem(item, {
        ...item,
        title: "New title",
        description: "New notes",
        length: 120,
      })
    ).toStrictEqual({ kind: "item", songIds: [], filesChanged: false });
    expect(
      changedPlanItem(item, {
        ...item,
        key: { id: "key-d", name: "D", startingKey: "D", endingKey: "D" },
      })
    ).toStrictEqual({ kind: "item", songIds: ["song-1"], filesChanged: true });
    expect(
      failedPlanItemsChange(new Error("Unknown save outcome"), {
        kind: "order",
      })
    ).toStrictEqual({ kind: "order" });
  });

  it("refreshes the plan's paginated files after an arrangement change without reloading", async () => {
    vi.useFakeTimers();
    const queryClient = new QueryClient();
    const queryKey = ["plan-items", "service-1", "plan-1"] as const;
    const filesKey = ["plan-files", "service-1", "plan-1"] as const;
    const otherFilesKey = ["plan-files", "service-1", "plan-2"] as const;
    let savedArrangement = "old";
    const observer = new InfiniteQueryObserver(queryClient, {
      queryKey: filesKey,
      initialPageParam: 0,
      queryFn: ({ pageParam }) => ({
        files: [`${savedArrangement}-${pageParam === 0 ? "chart" : "audio"}`],
        nextOffset: pageParam === 0 ? 100 : null,
      }),
      getNextPageParam: (last) => last.nextOffset ?? undefined,
      staleTime: Infinity,
    });
    const unsubscribe = observer.subscribe(() => {});
    await observer.refetch();
    await observer.fetchNextPage();
    queryClient.setQueryData(otherFilesKey, { files: ["other-plan-chart"] });

    savedArrangement = "new";
    settlePlanItemsQuery(queryClient, queryKey, {
      kind: "item",
      songIds: [],
      filesChanged: true,
    });
    await vi.advanceTimersByTimeAsync(PLAN_ITEMS_MUTATION_RECONCILE_DELAY_MS);

    expect(
      observer.getCurrentResult().data?.pages.flatMap((page) => page.files)
    ).toStrictEqual(["new-chart", "new-audio"]);
    expect(queryClient.getQueryState(otherFilesKey)?.isInvalidated).toBeFalsy();
    expect(queryClient.getQueryData(otherFilesKey)).toStrictEqual({
      files: ["other-plan-chart"],
    });
    unsubscribe();
    queryClient.clear();
  });

  it("refreshes song history and suggested options after a plan edit", async () => {
    vi.useFakeTimers();
    const queryClient = new QueryClient();
    let savedKey = "C";
    const observers = [
      new QueryObserver(queryClient, {
        queryKey: ["song-history", "song-1"],
        queryFn: () => savedKey,
        staleTime: Infinity,
      }),
      new QueryObserver(queryClient, {
        queryKey: ["song-options", "song-1", "service-1"],
        queryFn: () => savedKey,
        staleTime: Infinity,
      }),
    ];
    const unsubscribe = observers.map((observer) =>
      observer.subscribe(() => {})
    );
    await Promise.all(
      observers.map(async (observer) => await observer.refetch())
    );
    savedKey = "D";
    settlePlanItemsQuery(queryClient, ["plan-items", "service-1", "plan-1"], {
      kind: "item",
      songIds: ["song-1"],
      filesChanged: true,
    });
    await vi.advanceTimersByTimeAsync(PLAN_ITEMS_MUTATION_RECONCILE_DELAY_MS);
    expect(
      observers.map((observer) => observer.getCurrentResult().data)
    ).toStrictEqual(["D", "D"]);
    for (const stop of unsubscribe) {
      stop();
    }
    queryClient.clear();
  });

  it("loads files from an empty arrangement after overlapping edits finish", async () => {
    vi.useFakeTimers();
    const queryClient = new QueryClient();
    const queryKey = ["plan-items", "service-1", "plan-1"] as const;
    let serverFiles: string[] = [];
    const observer = new QueryObserver(queryClient, {
      queryKey: ["plan-files", "service-1", "plan-1"],
      queryFn: () => serverFiles,
      staleTime: Infinity,
    });
    const unsubscribe = observer.subscribe(() => {});
    await observer.refetch();
    settlePlanItemsQuery(queryClient, queryKey, {
      kind: "item",
      songIds: [],
      filesChanged: true,
    });
    const finishEdit = Promise.withResolvers<undefined>();
    const mutation = new MutationObserver(queryClient, {
      mutationKey: queryKey,
      mutationFn: async () => {
        await finishEdit.promise;
        serverFiles = ["new-arrangement-chart"];
      },
      onSettled: () => {
        settlePlanItemsQuery(queryClient, queryKey, {
          kind: "item",
          songIds: [],
          filesChanged: true,
        });
      },
    });
    const edit = mutation.mutate();
    await vi.advanceTimersByTimeAsync(PLAN_ITEMS_MUTATION_RECONCILE_DELAY_MS);
    expect(observer.getCurrentResult().data).toStrictEqual([]);
    finishEdit.resolve();
    await edit;
    await vi.advanceTimersByTimeAsync(PLAN_ITEMS_MUTATION_RECONCILE_DELAY_MS);
    expect(observer.getCurrentResult().data).toStrictEqual([
      "new-arrangement-chart",
    ]);
    unsubscribe();
    queryClient.clear();
  });

  it("keeps an added song visible while a key edit outlasts an earlier refresh timer", async () => {
    vi.useFakeTimers();
    const queryClient = new QueryClient();
    const queryKey = ["plan-items", "service-1", "plan-1"] as const;
    let serverItems = [createItem("opening", 1)];
    const observer = new QueryObserver(queryClient, {
      queryKey,
      queryFn: () => serverItems,
      staleTime: Infinity,
    });
    const unsubscribe = observer.subscribe(() => {});
    await observer.refetch();
    queryClient.setQueryData(queryKey, [
      createItem("opening", 1),
      createSongItem("new-song", 2, "song-1"),
    ]);
    // The add has settled, and its refresh will fire during the following key edit.
    settlePlanItemsQuery(queryClient, queryKey, { kind: "order" });
    const finishEdit = Promise.withResolvers<undefined>();
    const mutation = new MutationObserver(queryClient, {
      mutationKey: queryKey,
      mutationFn: async () => {
        await finishEdit.promise;
      },
      onSettled: () => {
        settlePlanItemsQuery(queryClient, queryKey, { kind: "order" });
      },
    });
    const edit = mutation.mutate();
    await vi.advanceTimersByTimeAsync(PLAN_ITEMS_MUTATION_RECONCILE_DELAY_MS);
    expect(
      queryClient.getQueryData<PlanItem[]>(queryKey)?.map((item) => item.id)
    ).toStrictEqual(["opening", "new-song"]);
    serverItems = [
      createItem("opening", 1),
      {
        ...createSongItem("new-song", 2, "song-1"),
        key: { id: "key-d", name: "D", startingKey: "D", endingKey: "D" },
      },
    ];
    finishEdit.resolve();
    await edit;
    // Once editing finishes, the next refresh is allowed to reconcile again.
    await vi.advanceTimersByTimeAsync(PLAN_ITEMS_MUTATION_RECONCILE_DELAY_MS);
    expect(
      queryClient.getQueryData<PlanItem[]>(queryKey)?.map((item) => item.id)
    ).toStrictEqual(["opening", "new-song"]);
    expect(queryClient.getQueryData<PlanItem[]>(queryKey)?.[1].key?.name).toBe(
      "D"
    );
    unsubscribe();
    queryClient.clear();
  });

  it("drops the saved plan as a change starts, so a closed tab reopens up to date", () => {
    installLocalStorageMock();
    const queryClient = new QueryClient();
    const queryKey = ["plan-items", "service-1", "plan-1"] as const;
    savedPlanItems.write("service-1", "plan-1", [createItem("item-1", 1)]);

    applyPlanItemsOptimisticUpdate(queryClient, queryKey, () => [
      createItem("item-2", 1),
    ]);

    expect(
      savedPlanItems.read("service-1", "plan-1")?.data[0]?.id ?? "nothing saved"
    ).toBe("nothing saved");
  });

  it("keeps persisted song metadata for reorders and clears it for changed songs", () => {
    installLocalStorageMock();
    const queryClient = new QueryClient();
    const queryKey = ["plan-items", "service-1", "plan-1"] as const;
    savedPlanItems.write("service-1", "plan-1", [createItem("item-1", 1)]);
    writeCachedSongSearch("build", [
      {
        id: "song-1",
        title: "Build My Life",
        author: "Pat Barrett",
        themes: "Worship",
        hidden: false,
        lastScheduledAt: new Date("2026-05-17T16:00:00.000Z"),
      },
    ]);
    writeCachedSongOptions("song-1", "service-1", songOptions());
    expect([
      savedPlanItems.read("service-1", "plan-1")?.data[0]?.id,
      readCachedSongSearch("build")?.data[0]?.id,
      readCachedSongOptions("song-1", "service-1")?.data.song.id,
    ]).toStrictEqual(["item-1", "song-1", "song-1"]);

    settlePlanItemsQuery(queryClient, queryKey, { kind: "order" });

    expect(savedPlanItems.read("service-1", "plan-1")).toBeUndefined();
    expect(readCachedSongSearch("build")?.data[0]?.id).toBe("song-1");
    expect(readCachedSongOptions("song-1", "service-1")?.data.song.id).toBe(
      "song-1"
    );
    settlePlanItemsQuery(queryClient, queryKey, {
      kind: "item",
      songIds: ["song-1"],
      filesChanged: true,
    });
    expect([
      readCachedSongSearch("build"),
      readCachedSongOptions("song-1", "service-1"),
    ]).toStrictEqual([undefined, undefined]);
  });
});

const ids = (list: PlanItem[]) => list.map((item) => item.id);

describe("positional plan edits", () => {
  const items = [createItem("a", 1), createItem("b", 2), createItem("c", 3)];

  it("inserts after an item, at the top, or at the end", () => {
    const added = createItem("new", 0);

    expect(
      ids(insertPlanItem(items, added, { afterItemId: "a" }))
    ).toStrictEqual(["a", "new", "b", "c"]);
    expect(
      ids(insertPlanItem(items, added, { afterItemId: null }))
    ).toStrictEqual(["new", "a", "b", "c"]);
    expect(ids(insertPlanItem(items, added))).toStrictEqual([
      "a",
      "b",
      "c",
      "new",
    ]);
    expect(
      ids(insertPlanItem(items, added, { afterItemId: "missing" }))
    ).toStrictEqual(["a", "b", "c", "new"]);
    expect(
      insertPlanItem(items, added, { afterItemId: "a" }).map(
        (item) => item.sequence
      )
    ).toStrictEqual([1, 2, 3, 4]);
  });

  it("shifts an item by one and keeps the ends in place", () => {
    expect(ids(shiftPlanItem(items, "b", -1))).toStrictEqual(["b", "a", "c"]);
    expect(ids(shiftPlanItem(items, "b", 1))).toStrictEqual(["a", "c", "b"]);
    expect(shiftPlanItem(items, "a", -1)).toBe(items);
    expect(shiftPlanItem(items, "c", 1)).toBe(items);
  });
});
