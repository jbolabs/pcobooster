import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createIntentPrefetcher,
  INTENT_PREFETCH_DWELL_MS,
} from "./intent-prefetch";

type Deferred = PromiseWithResolvers<null>;

const setup = ({ fresh = new Set<string>() } = {}) => {
  const calls: string[] = [];
  const deferreds: Deferred[] = [];
  const prefetcher = createIntentPrefetcher<string>({
    dwellMs: INTENT_PREFETCH_DWELL_MS,
    keyOf: (id) => id,
    isFresh: (id) => fresh.has(id),
    prefetch: async (id) => {
      calls.push(id);
      const deferred = Promise.withResolvers<null>();
      deferreds.push(deferred);
      await deferred.promise;
    },
  });
  return { calls, deferreds, prefetcher };
};

const settle = async (deferred: Deferred | undefined) => {
  deferred?.resolve(null);
  await vi.advanceTimersByTimeAsync(0);
};

describe(createIntentPrefetcher, () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("prefetches only after the pointer rests for the full dwell", async () => {
    const { calls, prefetcher } = setup();

    prefetcher.start("a");
    await vi.advanceTimersByTimeAsync(INTENT_PREFETCH_DWELL_MS - 1);
    expect(calls).toStrictEqual([]);

    await vi.advanceTimersByTimeAsync(1);
    expect(calls).toStrictEqual(["a"]);
  });

  it("prefetches nothing when the pointer sweeps across rows", async () => {
    const { calls, prefetcher } = setup();

    prefetcher.start("a");
    await vi.advanceTimersByTimeAsync(80);
    prefetcher.end("a");
    prefetcher.start("b");
    await vi.advanceTimersByTimeAsync(80);
    prefetcher.end("b");
    prefetcher.start("c");
    await vi.advanceTimersByTimeAsync(INTENT_PREFETCH_DWELL_MS - 1);
    prefetcher.end("c");
    await vi.advanceTimersByTimeAsync(INTENT_PREFETCH_DWELL_MS * 2);

    expect(calls).toStrictEqual([]);
  });

  it("restarts the dwell when intent moves to another row without leaving", async () => {
    const { calls, prefetcher } = setup();

    prefetcher.start("a");
    await vi.advanceTimersByTimeAsync(INTENT_PREFETCH_DWELL_MS - 50);
    prefetcher.start("b");
    await vi.advanceTimersByTimeAsync(INTENT_PREFETCH_DWELL_MS - 1);
    expect(calls).toStrictEqual([]);

    await vi.advanceTimersByTimeAsync(1);
    expect(calls).toStrictEqual(["b"]);
  });

  it("keeps the dwell running when focus arrives on the hovered row", async () => {
    const { calls, prefetcher } = setup();

    prefetcher.start("a");
    await vi.advanceTimersByTimeAsync(INTENT_PREFETCH_DWELL_MS - 100);
    prefetcher.start("a");
    await vi.advanceTimersByTimeAsync(100);

    expect(calls).toStrictEqual(["a"]);
  });

  it("ignores a leave event for a row that is not pending", async () => {
    const { calls, prefetcher } = setup();

    prefetcher.start("b");
    prefetcher.end("a");
    await vi.advanceTimersByTimeAsync(INTENT_PREFETCH_DWELL_MS);

    expect(calls).toStrictEqual(["b"]);
  });

  it("cancels a pending dwell", async () => {
    const { calls, prefetcher } = setup();

    prefetcher.start("a");
    prefetcher.cancel();
    await vi.advanceTimersByTimeAsync(INTENT_PREFETCH_DWELL_MS);

    expect(calls).toStrictEqual([]);
  });

  it("runs at most one prefetch at a time and drops dwells that end meanwhile", async () => {
    const { calls, deferreds, prefetcher } = setup();

    prefetcher.start("a");
    await vi.advanceTimersByTimeAsync(INTENT_PREFETCH_DWELL_MS);
    prefetcher.start("b");
    await vi.advanceTimersByTimeAsync(INTENT_PREFETCH_DWELL_MS);
    expect(calls).toStrictEqual(["a"]);

    await settle(deferreds[0]);
    prefetcher.start("c");
    await vi.advanceTimersByTimeAsync(INTENT_PREFETCH_DWELL_MS);
    expect(calls).toStrictEqual(["a", "c"]);
  });

  it("frees the single flight after a failed prefetch", async () => {
    const { calls, deferreds, prefetcher } = setup();

    prefetcher.start("a");
    await vi.advanceTimersByTimeAsync(INTENT_PREFETCH_DWELL_MS);
    deferreds[0]?.reject(new Error("Planning Center rate limited"));
    await vi.advanceTimersByTimeAsync(0);

    prefetcher.start("b");
    await vi.advanceTimersByTimeAsync(INTENT_PREFETCH_DWELL_MS);
    expect(calls).toStrictEqual(["a", "b"]);
  });

  it("lets a started prefetch finish after intent leaves", async () => {
    const { calls, deferreds, prefetcher } = setup();

    prefetcher.start("a");
    await vi.advanceTimersByTimeAsync(INTENT_PREFETCH_DWELL_MS);
    prefetcher.end("a");
    prefetcher.start("b");
    await vi.advanceTimersByTimeAsync(INTENT_PREFETCH_DWELL_MS);
    expect(calls).toStrictEqual(["a"]);

    await settle(deferreds[0]);
    prefetcher.start("b");
    await vi.advanceTimersByTimeAsync(INTENT_PREFETCH_DWELL_MS);
    expect(calls).toStrictEqual(["a", "b"]);
  });

  it("never prefetches a row whose data is fresh", async () => {
    const { calls, prefetcher } = setup({ fresh: new Set(["a"]) });

    prefetcher.start("a");
    await vi.advanceTimersByTimeAsync(INTENT_PREFETCH_DWELL_MS);

    expect(calls).toStrictEqual([]);
  });
});

/** A lane that holds every task until the test opens it. */
const heldLane = () => {
  const turns: { task: () => Promise<void>; signal: AbortSignal }[] = [];
  const schedule = async (task: () => Promise<void>, signal: AbortSignal) => {
    turns.push({ task, signal });
    await Promise.resolve();
  };
  const open = async () => {
    await Promise.all(
      turns
        .splice(0)
        .filter(({ signal }) => !signal.aborted)
        .map(async ({ task }) => {
          await task();
        })
    );
  };
  return { schedule, open };
};

const setupWithLane = (fresh = new Set<string>()) => {
  const calls: string[] = [];
  const lane = heldLane();
  const prefetcher = createIntentPrefetcher<string>({
    dwellMs: INTENT_PREFETCH_DWELL_MS,
    keyOf: (id) => id,
    isFresh: (id) => fresh.has(id),
    prefetch: async (id) => {
      calls.push(id);
      await Promise.resolve();
    },
    schedule: lane.schedule,
  });
  return { calls, lane, prefetcher };
};

describe("intent prefetches waiting in a lane", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("waits for its turn before prefetching", async () => {
    const { calls, lane, prefetcher } = setupWithLane();

    prefetcher.start("a");
    await vi.advanceTimersByTimeAsync(INTENT_PREFETCH_DWELL_MS);
    expect(calls).toStrictEqual([]);

    await lane.open();
    expect(calls).toStrictEqual(["a"]);
  });

  it("replaces a waiting prefetch with the newer intent", async () => {
    const { calls, lane, prefetcher } = setupWithLane();

    prefetcher.start("a");
    await vi.advanceTimersByTimeAsync(INTENT_PREFETCH_DWELL_MS);
    prefetcher.start("b");
    await vi.advanceTimersByTimeAsync(INTENT_PREFETCH_DWELL_MS);
    await lane.open();

    expect(calls).toStrictEqual(["b"]);
  });

  it("drops a waiting prefetch on cancel, as when the row is opened", async () => {
    const { calls, lane, prefetcher } = setupWithLane();

    prefetcher.start("a");
    await vi.advanceTimersByTimeAsync(INTENT_PREFETCH_DWELL_MS);
    prefetcher.cancel();
    await lane.open();

    expect(calls).toStrictEqual([]);
  });

  it("drops a waiting prefetch when intent leaves its target", async () => {
    const { calls, lane, prefetcher } = setupWithLane();

    prefetcher.start("a");
    await vi.advanceTimersByTimeAsync(INTENT_PREFETCH_DWELL_MS);
    prefetcher.end("a");
    await lane.open();

    expect(calls).toStrictEqual([]);
  });

  it("keeps a waiting prefetch when an unrelated target loses intent", async () => {
    const { calls, lane, prefetcher } = setupWithLane();

    prefetcher.start("a");
    await vi.advanceTimersByTimeAsync(INTENT_PREFETCH_DWELL_MS);
    prefetcher.end("b");
    await lane.open();

    expect(calls).toStrictEqual(["a"]);
  });

  it("skips a target that loaded while its prefetch waited", async () => {
    const fresh = new Set<string>();
    const { calls, lane, prefetcher } = setupWithLane(fresh);

    prefetcher.start("a");
    await vi.advanceTimersByTimeAsync(INTENT_PREFETCH_DWELL_MS);
    fresh.add("a");
    await lane.open();

    expect(calls).toStrictEqual([]);
  });
});
