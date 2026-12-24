/**
 * Publishes an over-the-air JavaScript update to the iOS builds whose native layer it fits, or
 * rolls them back to the JavaScript they shipped with. Run from this Mac; see
 * docs/ci-cd.md#ios-updates-over-the-air.
 *
 *   bun run ios:update [--stage prod|local] [--testers]
 *     [--rollback [--runtime-version <fingerprint>]] [--yes]
 *   bun run ios:update --promote <update-id> --runtime-version <fingerprint>
 *
 * Production (`--stage prod`, the default):
 * 1. Refuses automation, an analytics key other than the committed one, and a signing key the
 *    builds' certificate does not accept, before running anything.
 * 2. Requires HEAD to be origin/main with no changes, and production's API to serve that commit:
 *    an update never runs ahead of the API it calls. Then `bun install --frozen-lockfile`,
 *    `bun run ci`, and the Release simulator smoke, none of which sees the signing key.
 * 3. Resolves the runtime version (Expo's fingerprint of the native layer), exports the iOS
 *    bundle with the committed analytics key and this revision, and checks it: Hermes bytecode
 *    the shipped engine reads (the Release Hermes gate) that embeds the analytics key.
 * 4. Builds the manifest, signs it and its "no update available" answer, checks both against the
 *    committed certificate, and asks for the update id's first 8 characters (unless --yes).
 * 5. Deploys `alchemy.mobile-updates.ts` with the operator's Alchemy login: files first, the answer
 *    last. Then asks the live route as a phone would and verifies every signature and asset hash.
 *
 * `--testers` publishes, or rolls back, for TestFlight phones alone. `--promote` then gives everyone
 * the update testers have, as it was signed for them; it exports and signs nothing.
 *
 * `--rollback` signs a "roll back to embedded" answer instead of exporting anything; phones of the
 * runtime version return to their build's own JavaScript on their next launch. It needs no
 * preflight, only the runtime version: `--runtime-version`, or a clean checkout's. `--stage local`
 * rehearses against `bun run dev` from any checkout, without the preflight.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { createInterface } from "node:readline/promises";

import {
  DEFAULT_DEV_PORT_BASE,
  devOrigin,
  devPorts,
  parseDevPortBase,
  worktreeDevPortBase,
} from "@pcobooster/config/dev-ports";
import { encodePublishedUpdate } from "@pcobooster/contracts/mobile-updates";
import type {
  PublishedUpdate,
  UpdateAudience,
} from "@pcobooster/contracts/mobile-updates";

import rootPackage from "../../../../package.json" with { type: "json" };
import { readVersion } from "../../../../scripts/cloudflare/verify-deployment";
import { sourceState } from "../release/artifact-provenance";
import { assertPinnedBun, automationMarker } from "../release/release-rules";
import { checkLiveUpdate, readLiveAnswer } from "./live-check";
import type { ExpectedAnswer, LiveAnswer, LiveCheckReport } from "./live-check";
import { encodePreparedRelease, RELEASE_VARIABLE } from "./prepared-release";
import type { PreparedRelease, UpdateStage } from "./prepared-release";
import {
  assertPlainExport,
  assertRuntimeVersion,
  exportEnvironment,
  exportSteps,
  exportUpdate,
  resolveRuntimeVersion,
  withoutCredentials,
} from "./update-export";
import type { Env, ExportDependencies } from "./update-export";
import { publishedRollBack, publishedUpdate } from "./update-manifest";
import type { Sign, Upload } from "./update-manifest";
import {
  CERTIFICATE_PATH,
  signerFromEnvironment,
  verifierFromCertificate,
} from "./update-signing";
import type { Verify } from "./update-signing";

/** The Cloudflare account the stacks live in; not a secret (`alchemy.ci.ts`). */
const CLOUDFLARE_ACCOUNT_ID = "984b82870acd18daf8bda97bad966b38";
const PRODUCTION_ORIGIN = "https://pcobooster.com";

export interface UpdateCheckout {
  readonly head: string;
  readonly originMain: string;
  readonly dirty: boolean;
}

export interface PublishDependencies extends ExportDependencies {
  /** Fetches origin/main and reports where this checkout stands. */
  readonly checkout: () => UpdateCheckout;
  /** The commit production's API serves, or undefined when it does not answer. */
  readonly productionApiRevision: () => Promise<string | undefined>;
  /** What the update route tells a runtime version's phones now. */
  readonly liveAnswer: (
    origin: string,
    runtimeVersion: string,
    audience: UpdateAudience
  ) => Promise<LiveAnswer>;
  /** Saves the prepared release; returns the file the publishing stack reads. */
  readonly saveRelease: (release: PreparedRelease, revision: string) => string;
  readonly confirm: (summary: string, code: string) => Promise<boolean>;
  readonly checkLive: (
    origin: string,
    runtimeVersion: string,
    audience: UpdateAudience,
    expected: ExpectedAnswer
  ) => Promise<LiveCheckReport>;
}

export interface PublishOptions {
  readonly env: Env;
  readonly stage: UpdateStage;
  /** Testers alone, or everyone, testers included. */
  readonly audience: UpdateAudience;
  readonly rollback: boolean;
  /** For a rollback, the runtime version to roll back; this checkout's by default. */
  readonly runtimeVersion?: string;
  /** The product origin of the local stack, for `--stage local`. */
  readonly localOrigin: string;
  readonly sign: Sign;
  readonly verify: Verify;
}

export interface PublishResult {
  readonly stage: UpdateStage;
  readonly runtimeVersion: string;
  readonly revision: string;
  readonly summary: string;
}

const assertLocalRun = (env: Env): void => {
  const marker = automationMarker(env);
  if (marker !== null) {
    throw new Error(
      `${marker} marks this run as automation. Updates are published from a person's Mac.`
    );
  }
  assertPlainExport(env);
};

const assertOnOriginMain = (checkout: UpdateCheckout, when: string): void => {
  if (checkout.dirty) {
    throw new Error(
      `The checkout has changes ${when}. Publish only committed source.`
    );
  }
  if (checkout.head !== checkout.originMain) {
    throw new Error(
      `HEAD ${checkout.head} is not origin/main ${checkout.originMain}. Publish only what main deployed.`
    );
  }
};

/** Signs `published`, then checks every signature against the builds' certificate. */
export const verified = (
  published: PublishedUpdate,
  verify: Verify
): PublishedUpdate => {
  const parts =
    published._tag === "Update"
      ? [published.manifest, published.noUpdateAvailable]
      : [published.directive, published.noUpdateAvailable];
  if (!parts.every((part) => verify(part.body, part.signature))) {
    throw new Error(
      "A signature does not verify against certs/updates-certificate.pem. Nothing was published."
    );
  }
  return published;
};

export const expectedAnswer = (published: PublishedUpdate): ExpectedAnswer =>
  published._tag === "Update"
    ? {
        kind: "update",
        updateId: published.updateId,
        manifest: published.manifest.body,
        noUpdateAvailable: published.noUpdateAvailable.body,
      }
    : {
        kind: "rollBackToEmbedded",
        directive: published.directive.body,
        noUpdateAvailable: published.noUpdateAvailable.body,
      };

/**
 * Rolling back a runtime version no phone has an update for would report success and change
 * nothing for the builds actually running the update.
 */
const assertUpdatePublished = async (
  deps: PublishDependencies,
  options: PublishOptions,
  origin: string,
  runtimeVersion: string
): Promise<void> => {
  const { stage, audience } = options;
  const live = await deps.liveAnswer(origin, runtimeVersion, audience);
  if (live.kind !== "update") {
    throw new Error(
      `${stage} has no update for runtime version ${runtimeVersion} to roll back. Pass the --runtime-version of the builds running it; \`bun run ios:update:status --runtime-version <fingerprint>\` shows what each is told.`
    );
  }
};

/**
 * A first update for a runtime version reaches only builds made with this exact native layer;
 * after a native change it reaches no installed build at all, which nothing else would show.
 */
const reachNote = async (
  deps: PublishDependencies,
  origin: string,
  runtimeVersion: string,
  audience: UpdateAudience
): Promise<string> => {
  const live = await deps.liveAnswer(origin, runtimeVersion, audience);
  return live.kind === "nothing"
    ? " Nothing is published for this runtime version yet: it reaches only builds whose `build/release/runtime-version` matches."
    : "";
};

const deployRelease = (
  deps: PublishDependencies,
  options: Pick<PublishOptions, "env" | "stage">,
  releasePath: string
): void => {
  deps.log(`==> Publishing to ${options.stage}`);
  const env = {
    ...withoutCredentials(options.env),
    [RELEASE_VARIABLE]: releasePath,
  };
  deps.run(
    "bun",
    [
      "alchemy",
      "deploy",
      "alchemy.mobile-updates.ts",
      "--stage",
      options.stage,
      "--yes",
    ],
    options.stage === "prod" ? { ...env, CLOUDFLARE_ACCOUNT_ID } : env,
    "."
  );
};

export interface PromoteOptions {
  readonly env: Env;
  readonly stage: UpdateStage;
  readonly localOrigin: string;
  readonly runtimeVersion: string;
  /** The update testers tried. */
  readonly updateId: string;
}

/** Gives everyone the update testers have, once it is confirmed to be the one that was tried. */
export const runUpdatePromotion = async (
  deps: PublishDependencies,
  options: PromoteOptions
): Promise<PublishResult> => {
  assertLocalRun(options.env);
  const { stage, runtimeVersion, updateId } = options;
  assertRuntimeVersion(runtimeVersion);
  const origin = stage === "prod" ? PRODUCTION_ORIGIN : options.localOrigin;
  const tried = await deps.liveAnswer(origin, runtimeVersion, "testers");
  if (
    tried.kind !== "update" ||
    tried.updateId !== updateId ||
    !tried.signatureVerifies
  ) {
    throw new Error(
      `Testers do not have update ${updateId} for runtime version ${runtimeVersion}. Nothing was published.`
    );
  }
  const releasePath = deps.saveRelease(
    { _tag: "Promote", stage, runtimeVersion, updateId },
    tried.revision
  );
  if (
    !(await deps.confirm(
      `Give everyone on ${stage} update ${updateId}, from ${tried.revision}, for runtime version ${runtimeVersion}.`,
      updateId.slice(0, 8)
    ))
  ) {
    throw new Error("Not confirmed. Nothing was published.");
  }
  deployRelease(deps, options, releasePath);
  deps.log("==> Checking what phones now get");
  const now = await deps.liveAnswer(origin, runtimeVersion, "everyone");
  if (now.kind !== "update" || now.updateId !== updateId) {
    throw new Error(`Everyone does not get update ${updateId} yet.`);
  }
  return {
    stage,
    runtimeVersion,
    revision: tried.revision,
    summary: `update ${updateId} to everyone`,
  };
};

export const runUpdatePublish = async (
  deps: PublishDependencies,
  options: PublishOptions
): Promise<PublishResult> => {
  assertLocalRun(options.env);
  const production = options.stage === "prod";
  const plain = withoutCredentials(options.env);
  const before = deps.checkout();
  if (production && !options.rollback) {
    assertOnOriginMain(before, "before publishing");
    const served = await deps.productionApiRevision();
    if (served !== before.head) {
      throw new Error(
        `Production's API serves ${served ?? "no version"}, not ${before.head}. Wait for main's deploy to finish so the update never runs ahead of its API.`
      );
    }
  }
  if (
    options.rollback &&
    options.runtimeVersion === undefined &&
    before.dirty
  ) {
    throw new Error(
      "The checkout has changes, so its runtime version may match no build. Commit or stash them, or pass --runtime-version."
    );
  }
  const origin = production ? PRODUCTION_ORIGIN : options.localOrigin;
  const releaseEnv = exportEnvironment(options.env, before.head);
  // A rehearsal build asks the local stack, so its fingerprint is a different runtime version.
  const exportEnv = production
    ? releaseEnv
    : { ...releaseEnv, PCOB_UPDATES_URL: `${origin}/api/updates/manifest` };
  if (production && !options.rollback) {
    deps.log("==> Preflight: install, CI, and the Release simulator smoke");
    deps.run("bun", ["install", "--frozen-lockfile"], plain, ".");
    deps.run("bun", ["run", "ci"], plain, ".");
    deps.run(
      "bun",
      ["run", "--cwd", "apps/mobile", "ios:release-smoke", "--build"],
      plain,
      "."
    );
    const preflighted = deps.checkout();
    assertOnOriginMain(preflighted, "after preflight");
    if (preflighted.head !== before.head) {
      throw new Error("HEAD moved during preflight; publish again.");
    }
  }
  const runtimeVersion =
    options.runtimeVersion ?? resolveRuntimeVersion(deps, exportEnv);
  assertRuntimeVersion(runtimeVersion);

  let published: PublishedUpdate;
  let uploads: readonly Upload[] = [];
  let summary: string;
  let code: string;
  if (options.rollback) {
    await assertUpdatePublished(deps, options, origin, runtimeVersion);
    published = verified(
      publishedRollBack(deps.now(), options.sign),
      options.verify
    );
    summary = "roll back to the JavaScript each build shipped with";
    code = runtimeVersion.slice(0, 8);
  } else {
    const exported = exportUpdate(deps, {
      env: exportEnv,
      origin,
      revision: before.head,
      runtimeVersion,
    });
    const { id } = exported.manifest;
    ({ uploads } = exported);
    published = verified(
      publishedUpdate(exported.manifest, options.sign),
      options.verify
    );
    summary = `update ${id}`;
    code = id.slice(0, 8);
  }

  const release: PreparedRelease = {
    _tag: "Publish",
    stage: options.stage,
    audience: options.audience,
    runtimeVersion,
    revision: before.head,
    summary,
    record: encodePublishedUpdate(published),
    uploads,
  };
  const releasePath = deps.saveRelease(release, before.head);
  const reach = options.rollback
    ? ""
    : await reachNote(deps, origin, runtimeVersion, options.audience);
  if (
    !(await deps.confirm(
      `Publish to ${options.audience === "testers" ? "TestFlight testers" : "everyone"} on ${options.stage} for runtime version ${runtimeVersion}: ${summary}, from ${before.head}.${reach}`,
      code
    ))
  ) {
    throw new Error("Not confirmed. Nothing was published.");
  }
  deployRelease(deps, options, releasePath);
  deps.log("==> Checking what phones now get");
  await deps.checkLive(
    origin,
    runtimeVersion,
    options.audience,
    expectedAnswer(published)
  );
  return {
    stage: options.stage,
    runtimeVersion,
    revision: before.head,
    summary,
  };
};

const mobile = path.resolve(import.meta.dirname, "../..");
const repo = path.resolve(mobile, "../..");

const git = (args: readonly string[]): string => {
  const result = spawnSync("git", ["-C", repo, ...args], { encoding: "utf-8" });
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${result.stderr.trim()}`);
  }
  return result.stdout.trim();
};

const argument = (name: string): string | undefined => {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
};

const confirmOnTerminal = async (
  summary: string,
  code: string
): Promise<boolean> => {
  console.error(summary);
  if (process.argv.includes("--yes")) {
    return true;
  }
  if (!process.stdin.isTTY) {
    throw new Error("Confirm on a terminal, or pass --yes.");
  }
  const prompt = createInterface({
    input: process.stdin,
    output: process.stderr,
  });
  try {
    const answer = await prompt.question(`Type ${code} to publish: `);
    return answer.trim() === code;
  } finally {
    prompt.close();
  }
};

/** Whether this checkout is a linked worktree, whose `.git` is a file. */
const linkedWorktree = (): boolean => {
  try {
    return statSync(path.join(repo, ".git")).isFile();
  } catch {
    return false;
  }
};

/** The product origin `bun run dev` serves for this checkout (`scripts/cloudflare/dev-launch.ts`). */
const localOrigin = (env: Env): string => {
  let base = DEFAULT_DEV_PORT_BASE;
  if ((env.DEV_PORT_BASE ?? "").trim() !== "") {
    base = parseDevPortBase(env.DEV_PORT_BASE);
  } else if (linkedWorktree()) {
    base = worktreeDevPortBase(repo);
  }
  return devOrigin(devPorts(base).web);
};

const main = async (): Promise<void> => {
  assertPinnedBun(process.versions.bun ?? "", rootPackage.packageManager);
  const stageArgument = argument("--stage") ?? "prod";
  if (stageArgument !== "prod" && stageArgument !== "local") {
    throw new Error("--stage is prod or local.");
  }
  const verify = verifierFromCertificate(
    readFileSync(CERTIFICATE_PATH, "utf-8")
  );
  const deps: PublishDependencies = {
    ...exportSteps,
    checkout: () => {
      git(["fetch", "--quiet", "origin", "main"]);
      const source = sourceState(repo);
      return {
        head: source.revision,
        originMain: git(["rev-parse", "origin/main"]),
        dirty: source.dirty,
      };
    },
    productionApiRevision: async () => await readVersion(PRODUCTION_ORIGIN),
    liveAnswer: async (origin, runtimeVersion, audience) =>
      await readLiveAnswer({
        origin,
        runtimeVersion,
        audience,
        verify,
        fetch,
      }),
    saveRelease: (release, revision) => {
      const directory = path.join(mobile, "build/updates", revision);
      mkdirSync(directory, { recursive: true });
      const file = path.join(directory, `release-${release.stage}.json`);
      writeFileSync(
        file,
        encodePreparedRelease(
          release._tag === "Promote"
            ? release
            : {
                ...release,
                uploads: release.uploads.map((upload) => ({
                  ...upload,
                  path: path.join(mobile, upload.path),
                })),
              }
        )
      );
      return file;
    },
    confirm: confirmOnTerminal,
    checkLive: async (origin, runtimeVersion, audience, expected) => {
      const report = await checkLiveUpdate({
        origin,
        runtimeVersion,
        audience,
        expected,
        verify,
        fetch,
      });
      console.error(
        `Verified: ${report.answers.join("; ")}; ${report.assets} assets match their hashes.`
      );
      return report;
    },
  };
  const target = {
    env: process.env,
    stage: stageArgument,
    localOrigin: localOrigin(process.env),
  } as const;
  const runtimeVersion = argument("--runtime-version");
  const result = process.argv.includes("--promote")
    ? await runUpdatePromotion(deps, {
        ...target,
        runtimeVersion: runtimeVersion ?? "",
        updateId: argument("--promote") ?? "",
      })
    : await runUpdatePublish(deps, {
        ...target,
        audience: process.argv.includes("--testers") ? "testers" : "everyone",
        rollback: process.argv.includes("--rollback"),
        runtimeVersion,
        sign: signerFromEnvironment(process.env),
        verify,
      });
  console.log(JSON.stringify(result, null, 2));
};

if (import.meta.main) {
  try {
    await main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
