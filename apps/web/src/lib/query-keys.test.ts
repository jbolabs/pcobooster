import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { queryKeys } from "@/lib/query-keys";

const SOURCE_ROOT = path.join(import.meta.dirname, "..");
const SOURCE_FILE = /\.(?:ts|tsx)$/u;
const TEST_FILE = /\.test\.(?:ts|tsx)$/u;
/** A query key family written out by hand: `queryKey[0] === "x"` or `queryKey: ["x"`. */
const LITERAL_FAMILY =
  /queryKey\[0\] === "(?<compared>[^"]+)"|queryKey: \["(?<listed>[^"]+)"|QUERY_KEY = \["(?<constant>[^"]+)"/gu;

const sourceFiles = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      return sourceFiles(entryPath);
    }
    return SOURCE_FILE.test(entry.name) && !TEST_FILE.test(entry.name)
      ? [entryPath]
      : [];
  });

/** Every family `queryKeys` builds: the first element of each key it returns. */
const KEY_FAMILY = /\[\s*"(?<family>[^"]+)"/gu;
const knownFamilies = (): Set<string> =>
  new Set(
    [
      ...readFileSync(
        path.join(SOURCE_ROOT, "lib", "query-keys.ts"),
        "utf-8"
      ).matchAll(KEY_FAMILY),
    ].map(({ groups }) => groups?.family ?? "")
  );

describe("query key families", () => {
  it("names only families that queries still use", () => {
    const known = knownFamilies();
    const unknown = sourceFiles(SOURCE_ROOT).flatMap((file) =>
      [...readFileSync(file, "utf-8").matchAll(LITERAL_FAMILY)].flatMap(
        ({ groups }) => {
          const family =
            groups?.compared ?? groups?.listed ?? groups?.constant ?? "";
          return known.has(family) ? [] : [`${file}: ${family}`];
        }
      )
    );

    expect(unknown).toStrictEqual([]);
  });
});

describe("candidates for one open seat", () => {
  it("keeps the picker’s, the lineup’s, and Weeks’ lists apart", () => {
    const client = new QueryClient();
    const seat = "30106:12:34";
    client.setQueryData(queryKeys.seatPeople(seat), ["picker"]);
    client.setQueryData(queryKeys.lineupCandidates([seat]), [["lineup"]]);
    client.setQueryData(queryKeys.weeksCandidates([seat]), [{ week: 1 }]);

    expect(client.getQueryData(queryKeys.seatPeople(seat))).toStrictEqual([
      "picker",
    ]);
    expect(
      client.getQueryData(queryKeys.lineupCandidates([seat]))
    ).toStrictEqual([["lineup"]]);
  });
});
