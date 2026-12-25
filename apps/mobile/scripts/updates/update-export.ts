/**
 * Exports this checkout's JavaScript as an unsigned update, for a Mac publish (`publish.ts`) and
 * for GitHub's (`scripts/ios/update-release.ts`). Nothing here sees a credential.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

import { isRuntimeVersion } from "@pcobooster/contracts/mobile-updates";
import { Schema } from "effect";

import { releaseAnalyticsKey } from "../release/release-rules";
import {
  buildManifest,
  decodeExportMetadata,
  decodePublicAppConfig,
} from "./update-manifest";
import type { BuiltUpdate, ExportedFile } from "./update-manifest";
import { SIGNING_KEY_VARIABLE } from "./update-signing";

export type Env = Readonly<Record<string, string | undefined>>;

/** Credentials no step but the signer may see; Alchemy uses the operator's login instead. */
const WITHHELD = new Set([SIGNING_KEY_VARIABLE, "CLOUDFLARE_API_TOKEN"]);

/** The environment without the signing key or a Cloudflare token. */
export const withoutCredentials = (env: Env): Env =>
  Object.fromEntries(
    Object.entries(env).filter(([name]) => !WITHHELD.has(name))
  );

/**
 * Variables that would change what an update is or which builds it reaches; like
 * `release-ios.sh`, a publish refuses them rather than ship a build variant to every phone.
 */
const REFUSED: readonly (readonly [string, string])[] = [
  [
    "EXPO_PUBLIC_PCOB_RELEASE_SMOKE",
    "builds the fixture smoke app; unset it to publish.",
  ],
  [
    "EXPO_PUBLIC_DIAGNOSTICS_PROBES",
    "belongs to a separate internal verification build; unset it to publish.",
  ],
  [
    "PCOB_UPDATES_URL",
    "points builds at a local update server and changes the runtime version; unset it to publish.",
  ],
];

/** The inherited environment for an export: no `EXPO_PUBLIC_` value the source does not set. */
const withoutPublicValues = (env: Env): Env =>
  Object.fromEntries(
    Object.entries(env).filter(([name]) => !name.startsWith("EXPO_PUBLIC_"))
  );

/** A directory relative to the repository root that a step runs in. */
export type StepDirectory = "." | "apps/mobile";

/** The steps an export runs. */
export interface ExportDependencies {
  /** Runs one step with its output visible; throws when it fails. */
  readonly run: (
    command: string,
    args: readonly string[],
    env: Env,
    directory: StepDirectory
  ) => void;
  /** Runs one step and returns what it printed; throws when it fails. */
  readonly output: (
    command: string,
    args: readonly string[],
    env: Env,
    directory: StepDirectory
  ) => string;
  /** The export's `metadata.json` and the files it names, from `apps/mobile/<directory>`. */
  readonly readExport: (directory: string) => {
    readonly metadata: string;
    readonly files: (relative: string) => Uint8Array;
  };
  readonly now: () => Date;
  readonly log: (line: string) => void;
}

const runtimeVersionSchema = Schema.Struct({ runtimeVersion: Schema.String });
const decodeRuntimeVersion = Schema.decodeUnknownSync(
  Schema.fromJsonString(runtimeVersionSchema)
);

const HERMES_MAGIC = Buffer.from("c61fbc03c103191f", "hex");

/** Refuses the variables that would change what an update is, before running anything. */
export const assertPlainExport = (env: Env): void => {
  for (const [name, why] of REFUSED) {
    if ((env[name] ?? "") !== "") {
      throw new Error(`${name} ${why}`);
    }
  }
  releaseAnalyticsKey(env);
};

/** What an export of `revision` for production sees: no credential, and no stray public value. */
export const exportEnvironment = (env: Env, revision: string) => ({
  ...withoutPublicValues(withoutCredentials(env)),
  NODE_ENV: "production",
  EXPO_NO_DOTENV: "1",
  EXPO_PUBLIC_POSTHOG_KEY: releaseAnalyticsKey(env),
  EXPO_PUBLIC_SOURCE_REVISION: revision,
});

export const assertRuntimeVersion = (runtimeVersion: string): void => {
  if (!isRuntimeVersion(runtimeVersion)) {
    throw new Error(`${runtimeVersion} is not a runtime version fingerprint.`);
  }
};

/** The runtime version of this checkout: the builds an update exported from it can reach. */
export const resolveRuntimeVersion = (
  deps: Pick<ExportDependencies, "output">,
  env: Env
): string =>
  decodeRuntimeVersion(
    deps.output(
      "bunx",
      ["expo-updates", "runtimeversion:resolve", "--platform", "ios"],
      env,
      "apps/mobile"
    )
  ).runtimeVersion;

/** Exports this checkout's bundle, gates it, and builds the update for `runtimeVersion`. */
export const exportUpdate = (
  deps: ExportDependencies,
  context: {
    readonly env: Env;
    readonly origin: string;
    readonly revision: string;
    readonly runtimeVersion: string;
  }
): BuiltUpdate => {
  const directory = `build/updates/${context.revision}`;
  const exportDirectory = `${directory}/export`;
  deps.run("rm", ["-rf", directory], context.env, "apps/mobile");
  deps.run(
    "bunx",
    [
      "expo",
      "export",
      "--platform",
      "ios",
      "--output-dir",
      exportDirectory,
      "--dump-sourcemap",
      // Metro's cache could hold another revision's inlined `EXPO_PUBLIC_` values.
      "--clear",
    ],
    context.env,
    "apps/mobile"
  );
  const exported = deps.readExport(exportDirectory);
  const { ios } = decodeExportMetadata(exported.metadata).fileMetadata;
  const launch: ExportedFile = {
    path: path.join(exportDirectory, ios.bundle),
    bytes: exported.files(ios.bundle),
  };
  if (!Buffer.from(launch.bytes.subarray(0, 8)).equals(HERMES_MAGIC)) {
    throw new Error(`${ios.bundle} is not Hermes bytecode.`);
  }
  const analyticsKey = releaseAnalyticsKey(context.env);
  if (!Buffer.from(launch.bytes).includes(analyticsKey)) {
    throw new Error(
      "The exported JavaScript does not embed the PostHog project key; analytics and diagnostics would be off. Nothing was published."
    );
  }
  // Diagnostics name the JavaScript a phone runs by this revision.
  if (!Buffer.from(launch.bytes).includes(context.revision)) {
    throw new Error(
      `The exported JavaScript does not carry revision ${context.revision}; diagnostics would misname it. Nothing was published.`
    );
  }
  deps.log("==> Release Hermes gate (exported bytecode)");
  deps.run(
    "bun",
    ["run", "scripts/hermes-gate/gate.ts", "--bundle", launch.path],
    context.env,
    "apps/mobile"
  );
  const expoClient = decodePublicAppConfig(
    deps.output(
      "bunx",
      ["expo", "config", "--type", "public", "--json"],
      context.env,
      "apps/mobile"
    )
  );
  return buildManifest({
    runtimeVersion: context.runtimeVersion,
    createdAt: deps.now(),
    origin: context.origin,
    revision: context.revision,
    expoClient,
    launch,
    assets: ios.assets.map((asset) => ({
      path: path.join(exportDirectory, asset.path),
      bytes: exported.files(asset.path),
      ext: asset.ext,
    })),
  });
};

const mobile = path.resolve(import.meta.dirname, "../..");
const repo = path.resolve(mobile, "../..");

/** Exactly the given variables: what `env` leaves out, the step does not see. */
const spawnStep = (
  command: string,
  args: readonly string[],
  env: Env,
  directory: StepDirectory,
  capture: boolean
): string => {
  const childEnv: NodeJS.ProcessEnv = { ...process.env };
  for (const name of Object.keys(childEnv)) {
    Reflect.deleteProperty(childEnv, name);
  }
  Object.assign(childEnv, env);
  const step = spawnSync(command, args, {
    cwd: path.join(repo, directory),
    stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
    encoding: "utf-8",
    env: childEnv,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (step.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} exited ${step.status}.`);
  }
  return capture ? step.stdout : "";
};

/** Runs an export's steps for real. */
export const exportSteps: ExportDependencies = {
  run: (command, args, env, directory) => {
    spawnStep(command, args, env, directory, false);
  },
  output: (command, args, env, directory) =>
    spawnStep(command, args, env, directory, true),
  readExport: (directory) => {
    const root = path.join(mobile, directory);
    return {
      metadata: readFileSync(path.join(root, "metadata.json"), "utf-8"),
      files: (relative) => readFileSync(path.join(root, relative)),
    };
  },
  now: () => new Date(),
  log: (line) => {
    console.error(line);
  },
};
