import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * TanStack Router splits a route's `component` into its own chunk, but keeps `pendingComponent`
 * in the code every page downloads first. A skeleton that imports from its page therefore puts
 * the whole page in that first download.
 */
const sourceRoot = join(import.meta.dirname, "../apps/web/src");
const routesRoot = join(sourceRoot, "routes");

/** Packages only some pages use; they have no business in the first download. */
const pagePackages = ["@chenglou/pretext", "@dnd-kit/core", "react-day-picker"];

const runtimeImportPattern =
  /^(?:import|export)\s+(?!type\b)(?:(?<names>[^;"]*?)\s+from\s+)?"(?<specifier>[^"]+)";/gmu;
const optionPattern = (option: string) =>
  new RegExp(`\\b${option}:\\s*(?<name>\\w+)`, "u");

interface RuntimeImport {
  readonly names: string;
  readonly specifier: string;
}

const runtimeImports = (path: string): readonly RuntimeImport[] =>
  [...readFileSync(path, "utf8").matchAll(runtimeImportPattern)].map(
    ({ groups }) => ({
      names: groups?.names ?? "",
      specifier: groups?.specifier ?? "",
    })
  );

const resolveSource = (from: string, specifier: string): string | null => {
  if (!specifier.startsWith("@/") && !specifier.startsWith(".")) {
    return null;
  }
  const base = specifier.startsWith("@/")
    ? join(sourceRoot, specifier.slice(2))
    : resolve(dirname(from), specifier);
  return (
    [base, `${base}.ts`, `${base}.tsx`].find(
      (path) => existsSync(path) && statSync(path).isFile()
    ) ?? null
  );
};

/** Everything a module loads with it: our files, and the packages they name. */
const loadedWith = (entry: string): ReadonlySet<string> => {
  const loaded = new Set([entry]);
  for (const path of loaded) {
    if (!path.startsWith(sourceRoot)) {
      continue;
    }
    for (const { specifier } of runtimeImports(path)) {
      loaded.add(resolveSource(path, specifier) ?? specifier);
    }
  }
  return loaded;
};

const routeFiles = readdirSync(routesRoot, {
  recursive: true,
  encoding: "utf8",
})
  .filter((path) => path.endsWith(".tsx"))
  .map((path) => join(routesRoot, path));

/** Where the route's skeleton comes from. */
const skeletonModules = routeFiles.flatMap((route) => {
  const name = optionPattern("pendingComponent").exec(
    readFileSync(route, "utf8")
  )?.groups?.name;
  if (name === undefined) {
    return [];
  }
  const source = runtimeImports(route).find(({ names }) =>
    new RegExp(`\\b${name}\\b`, "u").test(names)
  );
  const path =
    source === undefined ? null : resolveSource(route, source.specifier);
  return [{ route: relative(sourceRoot, route), path }];
});

describe("route skeletons", () => {
  it("load without the pages they stand in for", () => {
    const heavy = skeletonModules.flatMap(({ route, path }) => {
      if (path === null) {
        return [`${route}: import its skeleton from a module of its own`];
      }
      const loaded = loadedWith(path);
      return [
        ...pagePackages.filter((name) => loaded.has(name)),
        ...[...loaded].filter((name) => name.endsWith("-page.tsx")),
      ].map((name) => `${route}: its skeleton loads ${name}`);
    });

    expect(skeletonModules.length).toBeGreaterThan(5);
    expect(heavy).toStrictEqual([]);
  });
});
