import { describe, expect, it } from "vitest";

import { describeOffline } from "@/lib/offline";

describe(describeOffline, () => {
  it("counts the changes that have not reached Planning Center", () => {
    expect([
      describeOffline(0),
      describeOffline(1),
      describeOffline(3),
    ]).toStrictEqual([
      "You’re offline",
      "Offline, 1 change waiting to save",
      "Offline, 3 changes waiting to save",
    ]);
  });
});
