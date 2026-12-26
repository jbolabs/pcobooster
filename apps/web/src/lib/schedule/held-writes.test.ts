import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { writeHeldInTurn } from "@/lib/schedule/held-writes";

/** What a page shows and what was saved, with one change that is refused. */
const makePage = () => {
  const events: string[] = [];
  return {
    events,
    apply: async (change: string, undone: Promise<boolean>) => {
      events.push(`show ${change}`);
      if (await undone) {
        events.push(`take back ${change}`);
        return;
      }
      events.push(`save ${change}`);
      if (change === "Jan 10") {
        throw new Error("Refused");
      }
    },
  };
};

describe(writeHeldInTurn, () => {
  beforeEach(() => {
    vi.stubGlobal("window", new EventTarget());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows every change, then saves them in order past one that fails", async () => {
    const { events, apply } = makePage();
    const failed = await writeHeldInTurn(
      ["Jan 3", "Jan 10", "Jan 17"],
      Promise.resolve(false),
      apply
    );
    expect(failed).toStrictEqual(["Jan 10"]);
    expect(events).toStrictEqual([
      "show Jan 3",
      "show Jan 10",
      "show Jan 17",
      "save Jan 3",
      "save Jan 10",
      "save Jan 17",
    ]);
  });

  it("takes them back from the last when undone, and saves none", async () => {
    const { events, apply } = makePage();
    await writeHeldInTurn(["Jan 3", "Jan 10"], Promise.resolve(true), apply);
    expect(events).toStrictEqual([
      "show Jan 3",
      "show Jan 10",
      "take back Jan 10",
      "take back Jan 3",
    ]);
  });
});
