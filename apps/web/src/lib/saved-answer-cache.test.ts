import { Schema } from "effect";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { writeBrowserStorage } from "@/lib/browser-storage";
import {
  clearSavedAnswers,
  createSavedAnswerCache,
} from "@/lib/saved-answer-cache";

/** `localStorage` that holds `capacity` entries, then throws as a full browser does. */
const installLocalStorage = (capacity = Number.POSITIVE_INFINITY) => {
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
        if (!storage.has(key) && storage.size >= capacity) {
          throw new Error("QuotaExceededError");
        }
        storage.set(key, value);
      },
    },
    dispatchEvent: () => true,
  });
  return storage;
};

const names = createSavedAnswerCache("names-v1", Schema.String);

describe(createSavedAnswerCache, () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1000);
  });

  it("reads back an answer with when it was saved", () => {
    installLocalStorage();
    names.write("a", "Ann");
    expect(names.read("a")).toStrictEqual({ savedAt: 1000, data: "Ann" });
  });

  it("makes room by dropping its oldest answers, never what the person wrote", () => {
    const storage = installLocalStorage(3);
    storage.set("pcobooster:chord-chart-draft", "my draft");
    names.write("newer-key-older-answer", "Ann");
    vi.setSystemTime(2000);
    names.write("kept", "Ben");
    vi.setSystemTime(3000);
    names.write("latest", "Cam");

    expect({
      oldest: names.read("newer-key-older-answer")?.data,
      kept: names.read("kept")?.data,
      latest: names.read("latest")?.data,
      draft: storage.get("pcobooster:chord-chart-draft"),
    }).toStrictEqual({
      oldest: undefined,
      kept: "Ben",
      latest: "Cam",
      draft: "my draft",
    });
  });

  it("gives way to what the person writes when storage is full", () => {
    const storage = installLocalStorage(2);
    names.write("older", "Ann");
    vi.setSystemTime(2000);
    names.write("newer", "Ben");
    writeBrowserStorage("pcobooster:chord-chart-draft:1", "my draft");
    expect([
      names.read("older")?.data,
      names.read("newer")?.data,
      storage.get("pcobooster:chord-chart-draft:1"),
    ]).toStrictEqual([undefined, "Ben", "my draft"]);
  });

  it("reads an answer that no longer fits its schema as missing", () => {
    const storage = installLocalStorage();
    const lengths = createSavedAnswerCache("names-v1", Schema.Finite);
    names.write("a", "Ann");
    lengths.write("b", 3);
    expect([
      storage.size,
      lengths.read("a")?.data,
      lengths.read("b")?.data,
    ]).toStrictEqual([2, undefined, 3]);
  });

  it("clears its own answers and leaves other caches", () => {
    installLocalStorage();
    const others = createSavedAnswerCache("others-v1", Schema.String);
    names.write("a", "Ann");
    others.write("a", "Oak");
    names.clear();
    expect([names.read("a")?.data, others.read("a")?.data]).toStrictEqual([
      undefined,
      "Oak",
    ]);
  });
});

describe(clearSavedAnswers, () => {
  it("clears every saved answer and keeps other browser data", () => {
    const storage = installLocalStorage();
    storage.set("pcobooster:theme", "dark");
    names.write("a", "Ann");
    clearSavedAnswers();
    expect([...storage.entries()]).toStrictEqual([
      ["pcobooster:theme", "dark"],
    ]);
  });
});
