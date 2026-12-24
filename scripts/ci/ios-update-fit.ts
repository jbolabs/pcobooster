/**
 * Says how a pull request reaches phones: over the air, or only through a new App Store build.
 * An update fits only builds with the same runtime version, Expo's fingerprint of the native layer
 * (docs/ci-cd.md#ios-updates-over-the-air), so this compares the base's and the pull request's.
 *
 *   bun scripts/ci/ios-update-fit.ts <base.json> <head.json>
 *
 * Both files are the output of `expo-updates runtimeversion:resolve --platform ios`. In GitHub
 * Actions it also writes the job summary and a `title` output, which names the visible check.
 */
import { appendFileSync, readFileSync } from "node:fs";
import process from "node:process";

import { Schema } from "effect";

const nativeLayerSchema = Schema.Struct({
  runtimeVersion: Schema.String,
  fingerprintSources: Schema.Array(
    Schema.Struct({
      type: Schema.String,
      hash: Schema.NullOr(Schema.String),
      /** Generated configuration has an id, a package a name and version, a file only its path. */
      id: Schema.optionalKey(Schema.String),
      name: Schema.optionalKey(Schema.String),
      version: Schema.optionalKey(Schema.String),
      filePath: Schema.optionalKey(Schema.String),
    })
  ),
});
export type NativeLayer = typeof nativeLayerSchema.Type;
type Source = NativeLayer["fingerprintSources"][number];

const decodeNativeLayer = Schema.decodeUnknownSync(
  Schema.fromJsonString(nativeLayerSchema)
);

export interface UpdateFit {
  readonly fits: boolean;
  /** The native inputs that differ, for the person deciding whether a new build is worth it. */
  readonly changes: readonly string[];
}

const sourceName = (source: Source): string =>
  source.name ?? source.id ?? source.filePath ?? source.type;

const byName = (layer: NativeLayer): ReadonlyMap<string, Source> =>
  new Map(
    layer.fingerprintSources.map((source) => [sourceName(source), source])
  );

const describeChange = (
  name: string,
  before: Source | undefined,
  after: Source | undefined
): string => {
  if (before === undefined) {
    return `${name} added`;
  }
  if (after === undefined) {
    return `${name} removed`;
  }
  return before.version === after.version
    ? `${name} changed`
    : `${name} ${before.version} to ${after.version}`;
};

export const updateFit = (base: NativeLayer, head: NativeLayer): UpdateFit => {
  if (base.runtimeVersion === head.runtimeVersion) {
    return { fits: true, changes: [] };
  }
  const before = byName(base);
  const after = byName(head);
  const names = [...new Set([...before.keys(), ...after.keys()])];
  return {
    fits: false,
    changes: names
      .filter((name) => before.get(name)?.hash !== after.get(name)?.hash)
      .map((name) => describeChange(name, before.get(name), after.get(name)))
      .toSorted(),
  };
};

const title = (fit: UpdateFit): string =>
  fit.fits ? "iPhone: over the air" : "iPhone: needs a new build";

const summary = (fit: UpdateFit): string =>
  fit.fits
    ? `### ${title(fit)}\n\nThe native layer is unchanged, so this can reach installed apps as an update.\n`
    : `### ${title(fit)}\n\nInstalled apps cannot receive this, or anything merged after it, until a build with these native changes is released:\n\n${fit.changes.map((change) => `- ${change}`).join("\n")}\n`;

if (import.meta.main) {
  const [basePath, headPath] = process.argv.slice(2);
  if (basePath === undefined || headPath === undefined) {
    throw new Error(
      "Usage: bun scripts/ci/ios-update-fit.ts <base.json> <head.json>"
    );
  }
  const fit = updateFit(
    decodeNativeLayer(readFileSync(basePath, "utf-8")),
    decodeNativeLayer(readFileSync(headPath, "utf-8"))
  );
  process.stdout.write(summary(fit));
  const { GITHUB_OUTPUT, GITHUB_STEP_SUMMARY } = process.env;
  if (GITHUB_OUTPUT !== undefined && GITHUB_STEP_SUMMARY !== undefined) {
    appendFileSync(GITHUB_OUTPUT, `title=${title(fit)}\n`);
    appendFileSync(GITHUB_STEP_SUMMARY, summary(fit));
  }
}
