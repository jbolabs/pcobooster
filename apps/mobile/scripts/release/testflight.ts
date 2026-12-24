/**
 * The TestFlight release from a person's Mac, for when GitHub cannot build one
 * (`ci-testflight.ts`): preflight, signed export, then `upload-export.ts`.
 *
 * Usage, from a clean checkout of origin/main with the Keychain `apple` scope:
 *   bun run secrets:run apple -- bun run --cwd apps/mobile ios:testflight [--yes]
 *
 * 1. Refuses automation, a preset BUILD_NUMBER, or a missing App Store Connect key.
 * 2. Requires HEAD to be origin/main with no changes, then `bun install --frozen-lockfile`,
 *    `bun run ci`, `bun run build`, and the Release simulator smoke. None of them sees the key.
 * 3. `release-ios.sh --no-upload`: a build number above every App Store Connect build and
 *    in-flight upload and every local claim, the Hermes gates, the embedded analytics key, and
 *    a signed export (the Apple account in Xcode unless PCOB_RELEASE_SIGNING says otherwise).
 * 4. `verifySignedExport`: the IPA is the archived, Hermes-gated bytecode, distribution-signed for
 *    the team, with symbols, maps, and smoke evidence for this revision.
 * 5. Rechecks that App Store Connect still has nothing at or above the number, asks for the build
 *    number to be typed back (unless --yes), and makes one `altool` upload. A failed upload is
 *    never retried: its number stays claimed, and a new release takes the next one.
 * 6. Polls App Store Connect until the build is VALID, fails processing, or 30 minutes pass.
 *
 * Source maps are not uploaded.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { createInterface } from "node:readline/promises";

import rootPackage from "../../../../package.json" with { type: "json" };
import { sourceState } from "./artifact-provenance";
import { ascKeyFromEnv } from "./asc";
import {
  assertPinnedBun,
  automationMarker,
  releaseAnalyticsKey,
} from "./release-rules";
import { releasePaths, runCommand } from "./signed-export";
import type { ArtifactIdentity } from "./signed-export";
import {
  PROCESSING_WAIT,
  processingProblem,
  readExported,
  releaseOutput,
  uploadDependencies,
  uploadExport,
} from "./upload-export";
import type {
  ExportedBuild,
  UploadDependencies,
  UploadOptions,
  UploadResult,
} from "./upload-export";

type Env = Readonly<Record<string, string | undefined>>;

const APPLE_KEYS: ReadonlySet<string> = new Set([
  "ASC_KEY_ID",
  "ASC_ISSUER_ID",
  "ASC_KEY_PATH",
  "ASC_KEY_P8_BASE64",
]);

/** The environment without the App Store Connect key, for every step that does not read it. */
export const withoutAppleKey = (env: Env): Env =>
  Object.fromEntries(
    Object.entries(env).filter(([name]) => !APPLE_KEYS.has(name))
  );

export interface Checkout {
  readonly head: string;
  readonly originMain: string;
  readonly dirty: boolean;
}

export interface LocalReleaseDependencies extends UploadDependencies {
  /** Fetches origin/main and reports where this checkout stands. */
  readonly checkout: () => Checkout;
  /** Runs one step with its output visible; throws when it fails. */
  readonly run: (command: string, args: readonly string[], env: Env) => void;
  readonly exported: () => ExportedBuild;
}

export interface LocalReleaseOptions extends UploadOptions {
  readonly env: Env;
}

/** Refusals that need no checkout, command, or network. */
const assertLocalRun = (env: Env): void => {
  const marker = automationMarker(env);
  if (marker !== null) {
    throw new Error(
      `${marker} marks this run as automation. Local TestFlight releases run on a person's Mac; automation uses ci-testflight.ts.`
    );
  }
  if ((env.BUILD_NUMBER ?? "") !== "") {
    throw new Error(
      "Unset BUILD_NUMBER: the release takes the next number above every App Store Connect build."
    );
  }
  if (ascKeyFromEnv(env) === null) {
    throw new Error(
      "Load the Keychain apple scope (ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8_BASE64): build numbers, upload, and processing all read App Store Connect."
    );
  }
  releaseAnalyticsKey(env);
};

const assertOnOriginMain = (checkout: Checkout, when: string): void => {
  if (checkout.dirty) {
    throw new Error(
      `The checkout has changes ${when}. Release only committed source.`
    );
  }
  if (checkout.head !== checkout.originMain) {
    throw new Error(
      `HEAD ${checkout.head} is not origin/main ${checkout.originMain}. Release only what main deployed.`
    );
  }
};

export const runLocalRelease = async (
  deps: LocalReleaseDependencies,
  options: LocalReleaseOptions
): Promise<UploadResult> => {
  assertLocalRun(options.env);
  const before = deps.checkout();
  assertOnOriginMain(before, "before the release");
  const plain = withoutAppleKey(options.env);
  deps.log(
    "==> Preflight: install, CI, build, and the Release simulator smoke"
  );
  deps.run("bun", ["install", "--frozen-lockfile"], plain);
  deps.run("bun", ["run", "ci"], plain);
  deps.run("bun", ["run", "build"], plain);
  deps.run(
    "bun",
    ["run", "--cwd", "apps/mobile", "ios:release-smoke", "--build"],
    plain
  );
  const preflighted = deps.checkout();
  assertOnOriginMain(preflighted, "after preflight");
  if (preflighted.head !== before.head) {
    throw new Error("HEAD moved during preflight; start the release again.");
  }

  deps.log("==> Signed export");
  deps.run("bash", ["apps/mobile/scripts/release-ios.sh", "--no-upload"], {
    ...options.env,
    PCOB_RELEASE_SIGNING:
      (options.env.PCOB_RELEASE_SIGNING ?? "") === ""
        ? "xcode-account"
        : options.env.PCOB_RELEASE_SIGNING,
  });
  const { build, revision } = deps.exported();
  if (revision !== before.head) {
    throw new Error(
      `The export is for ${revision}, not ${before.head}. Nothing was uploaded.`
    );
  }
  return await uploadExport(deps, { build, revision }, options);
};

const repo = path.resolve(import.meta.dirname, "../../../..");

const git = (args: readonly string[]): string => {
  const result = runCommand("git", ["-C", repo, ...args]);
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${result.stderr.trim()}`);
  }
  return result.stdout.trim();
};

const confirmOnTerminal = async (
  identity: ArtifactIdentity
): Promise<boolean> => {
  if (process.argv.includes("--yes")) {
    return true;
  }
  if (!process.stdin.isTTY) {
    throw new Error("Confirm the upload on a terminal, or pass --yes.");
  }
  const prompt = createInterface({
    input: process.stdin,
    output: process.stderr,
  });
  try {
    const answer = await prompt.question(
      `Upload pcobooster.com ${identity.version} (${identity.build}) from ${identity.sourceSha}, IPA sha256 ${identity.ipaSha256}?\nType the build number to upload: `
    );
    return answer.trim() === String(identity.build);
  } finally {
    prompt.close();
  }
};

const main = async (): Promise<void> => {
  assertPinnedBun(process.versions.bun ?? "", rootPackage.packageManager);
  // Refuse before reading anything from App Store Connect.
  assertLocalRun(process.env);
  const key = ascKeyFromEnv(process.env);
  if (key === null) {
    throw new Error("An App Store Connect key is required.");
  }
  const result = await runLocalRelease(
    {
      ...(await uploadDependencies(key, confirmOnTerminal)),
      checkout: () => {
        git(["fetch", "--quiet", "origin", "main"]);
        const source = sourceState(repo);
        return {
          head: source.revision,
          originMain: git(["rev-parse", "origin/main"]),
          dirty: source.dirty,
        };
      },
      run: (command, args, env) => {
        // Exactly the given variables: what `env` leaves out, the step does not see.
        const childEnv: NodeJS.ProcessEnv = { ...process.env };
        for (const name of Object.keys(childEnv)) {
          Reflect.deleteProperty(childEnv, name);
        }
        Object.assign(childEnv, env);
        const step = spawnSync(command, args, {
          cwd: repo,
          stdio: "inherit",
          env: childEnv,
        });
        if (step.status !== 0) {
          throw new Error(
            `${command} ${args.join(" ")} exited ${step.status}.`
          );
        }
      },
      exported: readExported,
    },
    {
      env: process.env,
      ...PROCESSING_WAIT,
    }
  );
  console.log(
    JSON.stringify(
      { ...result, export: releasePaths(releaseOutput).export },
      null,
      2
    )
  );
  const problem = processingProblem(result);
  if (problem !== null) {
    console.error(problem);
    process.exitCode = 1;
  }
};

if (import.meta.main) {
  try {
    await main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
