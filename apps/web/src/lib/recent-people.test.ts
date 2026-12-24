import { beforeEach, describe, expect, it, vi } from "vitest";

import { clearAccountScopedCaches } from "@/lib/account-scoped-caches";
import { readRecentPeople, rememberRecentPerson } from "@/lib/recent-people";

const installLocalStorageMock = () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      get length() {
        return storage.size;
      },
      key: (index: number) => [...storage.keys()][index] ?? null,
      getItem: (key: string) => storage.get(key) ?? null,
      removeItem: (key: string) => {
        storage.delete(key);
      },
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
    },
    dispatchEvent: () => true,
  });
};

describe("recent people", () => {
  beforeEach(installLocalStorageMock);

  it("keeps the newest first, once each, up to eight", () => {
    for (const id of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "5"]) {
      rememberRecentPerson(id);
    }
    expect(readRecentPeople()).toStrictEqual([
      "5",
      "9",
      "8",
      "7",
      "6",
      "4",
      "3",
      "2",
    ]);
  });

  it("starts over when the organization changes", () => {
    rememberRecentPerson("old-church");
    clearAccountScopedCaches();
    rememberRecentPerson("new-church");
    expect(readRecentPeople()).toStrictEqual(["new-church"]);
  });
});
