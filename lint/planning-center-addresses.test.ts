/**
 * Keeps `planningCenterAddresses`, what the tests' fake Planning Centers answer, true to Planning
 * Center's own reference in `docs/planning-center-api`, and complete for the server's source.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { planningCenterAddresses } from "@pcobooster/api/testing/planning-center-addresses";
import type { PlanningCenterAddress } from "@pcobooster/api/testing/planning-center-addresses";
import { describe, expect, it } from "vitest";

const root = path.join(import.meta.dirname, "..");
const references = {
  services: "docs/planning-center-api/services/2018-11-01/vertices",
  people: "docs/planning-center-api/people/2025-11-10/vertices",
};

interface Vertex {
  readonly actions: ReadonlySet<string>;
  /** Child name to the vertex it leads to. */
  readonly children: ReadonlyMap<string, string>;
  readonly includes: ReadonlySet<string>;
  readonly orders: ReadonlySet<string>;
  readonly queries: ReadonlySet<string>;
}

/** The rows under a heading, without the two header lines. */
const rowsUnder = (page: string, heading: string): string[][] => {
  const section = page.split(`\n## ${heading}\n`)[1]?.split("\n## ")[0] ?? "";
  return section
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .slice(2)
    .map((line) =>
      line
        .split("|")
        .slice(1, -1)
        .map((cell) => cell.trim())
    );
};

const namesUnder = (page: string, heading: string): Set<string> =>
  new Set(rowsUnder(page, heading).map(([, name = ""]) => name));

const readReference = (directory: string): ReadonlyMap<string, Vertex> => {
  const files = readdirSync(path.join(root, directory));
  const names = new Map(
    files.map((file) => {
      const name = path.basename(file, ".md");
      return [name.replaceAll("_", ""), name];
    })
  );
  return new Map(
    files.map((file) => {
      const page = readFileSync(path.join(root, directory, file), "utf-8");
      const children = rowsUnder(page, "Outbound Edges").map(
        ([edge = "", child = ""]): [string, string] => {
          const [target = ""] = edge.split("-");
          return [child, names.get(target) ?? target];
        }
      );
      return [
        path.basename(file, ".md"),
        {
          actions: new Set(
            rowsUnder(page, "Actions").map(([name = ""]) => name)
          ),
          children: new Map(children),
          includes: namesUnder(page, "Can Include"),
          orders: namesUnder(page, "Can Order"),
          queries: namesUnder(page, "Can Query"),
        },
      ];
    })
  );
};

const vertices = {
  services: readReference(references.services),
  people: readReference(references.people),
};

/** Parameters the reference leaves out, with where each was seen working. */
const seenLive = new Map([
  // 14 of 14 reads answered 200 in production, December 19 to 26, 2026.
  ["item", new Set(["include=item_assignments"])],
]);

/** Children the reference leaves out, with where each was seen working. */
const childrenSeenLive = new Map([
  // POST and DELETE both saved on the sandbox church, December 26, 2026.
  ["item", new Set(["item_assignments"])],
]);

/** What the reference does not say about an address, or an empty list. */
const undocumented = (address: PlanningCenterAddress): string[] => {
  if (address.path === "/v2/files") {
    // Its own host, described in Planning Center's "File Uploads" guide rather than a vertex.
    return [];
  }
  const [, app, , ...segments] = address.path.split("/");
  const reference = app === "people" ? vertices.people : vertices.services;
  let name = "organization";
  for (const segment of segments) {
    const vertex = reference.get(name);
    if (segment === "me" && name === "organization") {
      name = "person";
    } else if (vertex?.children.has(segment) === true) {
      name = vertex.children.get(segment) ?? "";
    } else if (
      !segment.startsWith("{") &&
      childrenSeenLive.get(name)?.has(segment) !== true &&
      vertex?.actions.has(segment) !== true
    ) {
      return [`${name} has no ${segment}`];
    }
  }
  const vertex = reference.get(name);
  const live = seenLive.get(name);
  const unknown = (kind: string, given: readonly string[] = []): string[] =>
    given.flatMap((value) => {
      // A nested include, such as `team_position.team`, is read from the vertex it goes through.
      const [first = "", second] = value.split(".");
      const known = {
        include:
          vertex?.includes.has(first) === true &&
          (second === undefined ||
            reference.get(first)?.includes.has(second) === true),
        order: vertex?.orders.has(value) === true,
        where: vertex?.queries.has(value.slice("where[".length, -1)) === true,
      }[kind];
      return known === true || live?.has(`${kind}=${value}`) === true
        ? []
        : [`${name} does not document ${kind}=${value}`];
    });
  return [
    ...unknown("include", address.include),
    ...unknown("order", address.order),
    ...unknown(
      "where",
      address.other?.filter((parameter) => parameter.startsWith("where["))
    ),
  ];
};

/** A path in the source, with `{}` for each `${...}`. */
const literalPath = /\/(?:services|people)\/v2(?:[\w/]|\$\{[^}]*\})*/gu;

const sourcePaths = (): Map<string, string> => {
  const source = path.join(root, "packages/api/src");
  const found = new Map<string, string>();
  for (const entry of readdirSync(source, { recursive: true })) {
    const file = String(entry);
    if (
      file.endsWith(".ts") &&
      !/^testing\/|\.(?:test|fixture)\.ts$/u.test(file)
    ) {
      const contents = readFileSync(path.join(source, file), "utf-8");
      for (const [match] of contents.matchAll(literalPath)) {
        found.set(match.replaceAll(/\$\{[^}]*\}/gu, "{}"), file);
      }
    }
  }
  return found;
};

const isListed = (sourcePath: string): boolean => {
  const segments = sourcePath.split("/");
  return planningCenterAddresses.some((address) => {
    const listed = address.path.split("/");
    return (
      listed.length === segments.length &&
      listed.every(
        (segment, index) =>
          segments[index] === segment ||
          // An id, or a word the source fills in, such as `accept` or `decline`.
          segments[index] === "{}"
      )
    );
  });
};

describe("the Planning Center addresses tests answer", () => {
  it("are all in Planning Center’s reference, with their parameters", () => {
    expect(
      planningCenterAddresses.flatMap((address) =>
        undocumented(address).map(
          (problem) => `${address.method} ${address.path}: ${problem}`
        )
      )
    ).toStrictEqual([]);
  });

  it("would not take the address Planning Center redirects", () => {
    expect(
      undocumented({
        method: "GET",
        path: "/services/v2/plans/{plan}/plan_times",
      })
    ).toStrictEqual(["organization has no plan_times"]);
  });

  it("cover every address written in the server’s source", () => {
    expect(
      [...sourcePaths()].flatMap(([sourcePath, file]) =>
        isListed(sourcePath) ? [] : [`${file}: ${sourcePath}`]
      )
    ).toStrictEqual([]);
  });
});
