import { onlineManager } from "@tanstack/react-query";
import { afterEach, describe, expect, it } from "vitest";

import { refreshWhileOnline } from "./connection";

const settles = async (work: Promise<unknown>): Promise<string> => {
  await work;
  return "done";
};

describe("pull to refresh without a connection", () => {
  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it("ends at once offline, without starting a read", async () => {
    onlineManager.setOnline(false);
    const started: string[] = [];
    const refresh = async () => {
      started.push("read");
      await Promise.withResolvers<undefined>().promise;
    };
    await expect(settles(refreshWhileOnline(refresh))).resolves.toBe("done");
    expect(started).toHaveLength(0);
  });

  it("ends when the connection is lost partway through", async () => {
    const held = Promise.withResolvers<undefined>();
    const refreshing = refreshWhileOnline(async () => {
      await held.promise;
    });
    onlineManager.setOnline(false);
    await expect(settles(refreshing)).resolves.toBe("done");
  });

  it("waits for the reads while online, and passes their failure on", async () => {
    const finished: string[] = [];
    await refreshWhileOnline(async () => {
      await Promise.resolve();
      finished.push("read");
    });
    expect(finished).toStrictEqual(["read"]);
    await expect(
      refreshWhileOnline(async () => {
        await Promise.reject(new Error("Planning Center is down"));
      })
    ).rejects.toThrow("Planning Center is down");
  });
});
