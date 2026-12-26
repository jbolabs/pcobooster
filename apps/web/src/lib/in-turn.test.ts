import { describe, expect, it } from "vitest";

import { inTurn } from "@/lib/in-turn";

describe(inTurn, () => {
  it("goes on past one that fails, one at a time", async () => {
    const order: string[] = [];
    const answer = await inTurn(["a", "b", "c"], async (entry) => {
      order.push(`${entry} starts`);
      await Promise.resolve();
      order.push(`${entry} ends`);
      if (entry === "b") {
        throw new Error("Refused");
      }
      return entry.toUpperCase();
    });
    expect(answer).toStrictEqual({
      done: [
        { entry: "a", result: "A" },
        { entry: "c", result: "C" },
      ],
      failed: ["b"],
    });
    expect(order).toStrictEqual([
      "a starts",
      "a ends",
      "b starts",
      "b ends",
      "c starts",
      "c ends",
    ]);
  });
});
