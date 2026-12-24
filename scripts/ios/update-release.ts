/**
 * Publishes iPhone updates from GitHub, one step per job, so each waits for its own approval
 * (`.github/workflows/ios-update.yml`, `ios-rollback.yml`; docs/ci-cd.md#ios-updates-over-the-air).
 *
 *   prepare <dir>                       Export this commit's JavaScript, unsigned, and say which
 *                                       builds it reaches and what is new in it. No credentials.
 *   testers <dir>                       Sign that export and give it to TestFlight phones.
 *   everyone <update-id> <fingerprint>  Give everyone the update testers have, as it was signed.
 *   rollback <testers|everyone> [build] Send a build's phones, the newest's by default, back to the
 *                                       JavaScript it shipped with.
 *
 * Every step reads production through workers.dev, because pcobooster.com challenges GitHub's
 * machines (docs/ci-cd.md#preview-lifecycle). Phones still download from pcobooster.com.
 */
import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  copyFileSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import process from "node:process";

import { encodePublishedUpdate } from "@pcobooster/contracts/mobile-updates";
import type { UpdateAudience } from "@pcobooster/contracts/mobile-updates";
import { Effect, Schema } from "effect";

import { runIdentityFromEnv } from "../../apps/mobile/scripts/release/ci-adapters";
import { assertPinnedBun } from "../../apps/mobile/scripts/release/release-rules";
import {
  checkLiveUpdate,
  readLiveAnswer,
} from "../../apps/mobile/scripts/updates/live-check";
import type { LiveAnswer } from "../../apps/mobile/scripts/updates/live-check";
import type { PreparedRelease } from "../../apps/mobile/scripts/updates/prepared-release";
import {
  expectedAnswer,
  verified,
} from "../../apps/mobile/scripts/updates/publish";
import { storeRelease } from "../../apps/mobile/scripts/updates/store-release";
import type { ReleaseBucket } from "../../apps/mobile/scripts/updates/store-release";
import {
  assertPlainExport,
  exportEnvironment,
  exportSteps,
  exportUpdate,
  resolveRuntimeVersion,
} from "../../apps/mobile/scripts/updates/update-export";
import type { ExportDependencies } from "../../apps/mobile/scripts/updates/update-export";
import {
  publishedRollBack,
  publishedUpdate,
  updateManifestSchema,
} from "../../apps/mobile/scripts/updates/update-manifest";
import type { Sign } from "../../apps/mobile/scripts/updates/update-manifest";
import {
  CERTIFICATE_PATH,
  signerFromEnvironment,
  verifierFromCertificate,
} from "../../apps/mobile/scripts/updates/update-signing";
import type { Verify } from "../../apps/mobile/scripts/updates/update-signing";
import rootPackage from "../../package.json" with { type: "json" };
import { readVersion } from "../cloudflare/verify-deployment";
import { buildName, releasedBuilds } from "./released-builds";
import type { ReleasedBuild } from "./released-builds";

type Env = Readonly<Record<string, string | undefined>>;

const PRODUCTION_ORIGIN = "https://pcobooster.com";
const WORKER_ORIGIN = "https://pcobooster-prod-web.jakebodea.workers.dev";

/** What one job hands the next: the unsigned update, and its files stored by hash. */
const exportedUpdateSchema = Schema.fromJsonString(
  Schema.Struct({
    manifest: updateManifestSchema,
    uploads: Schema.Array(
      Schema.Struct({ hash: Schema.String, contentType: Schema.String })
    ),
  })
);

/** Asks production as a phone would, by way of the Worker's own address. */
export const throughWorker =
  (fetchImpl: typeof fetch): typeof fetch =>
  async (input, init) => {
    const request = new Request(input, init);
    return await fetchImpl(
      new Request(
        request.url.replace(PRODUCTION_ORIGIN, WORKER_ORIGIN),
        request
      )
    );
  };

export interface UpdateReleaseDependencies {
  readonly steps: ExportDependencies;
  /** Where on disk an export left the file it calls `file`. */
  readonly exported: (file: string) => string;
  readonly builds: readonly ReleasedBuild[];
  /** The commit production's API serves. */
  readonly servedRevision: () => Promise<string | undefined>;
  /** What changed for the app since a commit, newest first, one line each. */
  readonly changesSince: (revision: string) => readonly string[];
  readonly bucket: () => ReleaseBucket<unknown, never>;
  readonly sign: () => Sign;
  readonly verify: Verify;
  readonly fetch: typeof fetch;
  /** Shows the person approving the release what it does. */
  readonly summarize: (markdown: string) => void;
  /** Names a value for the next job. */
  readonly output: (name: string, value: string) => void;
}

const live = async (
  deps: UpdateReleaseDependencies,
  runtimeVersion: string,
  audience: UpdateAudience
): Promise<LiveAnswer> =>
  await readLiveAnswer({
    origin: PRODUCTION_ORIGIN,
    runtimeVersion,
    audience,
    verify: deps.verify,
    fetch: deps.fetch,
  });

const store = async (
  deps: UpdateReleaseDependencies,
  release: PreparedRelease
): Promise<void> => {
  await Effect.runPromise(storeRelease(deps.bucket(), release));
};

export const prepare = async (
  deps: UpdateReleaseDependencies,
  input: {
    readonly env: Env;
    readonly revision: string;
    readonly directory: string;
  }
): Promise<void> => {
  const { env, revision, directory } = input;
  assertPlainExport(env);
  const served = await deps.servedRevision();
  if (served !== revision) {
    throw new Error(
      `Production serves ${served ?? "no version"}, not ${revision}. Wait for main's deploy to finish, then start this again.`
    );
  }
  const exportEnv = exportEnvironment(env, revision);
  const runtimeVersion = resolveRuntimeVersion(deps.steps, exportEnv);
  const reached = deps.builds.filter(
    (build) => build.runtimeVersion === runtimeVersion
  );
  const [oldest] = reached;
  if (oldest === undefined) {
    throw new Error(
      `No released build can take this update: the native layer changed since ${deps.builds.map(buildName).join(", ")}. Release a new build instead.`
    );
  }
  const current = await live(deps, runtimeVersion, "testers");
  const changes = deps.changesSince(
    current.kind === "update" ? current.revision : oldest.revision
  );
  if (changes.length === 0) {
    throw new Error("Nothing changed in the app since testers' last update.");
  }
  const { manifest, uploads } = exportUpdate(deps.steps, {
    env: exportEnv,
    origin: PRODUCTION_ORIGIN,
    revision,
    runtimeVersion,
  });
  mkdirSync(directory, { recursive: true });
  for (const upload of uploads) {
    copyFileSync(deps.exported(upload.path), path.join(directory, upload.hash));
  }
  writeFileSync(
    path.join(directory, "update.json"),
    Schema.encodeSync(exportedUpdateSchema)({
      manifest,
      uploads: uploads.map(({ hash, contentType }) => ({ hash, contentType })),
    })
  );
  deps.output("update-id", manifest.id);
  deps.output("runtime-version", runtimeVersion);
  deps.summarize(
    `### Update ${manifest.id.slice(0, 8)} for ${reached.map(buildName).join(", ")}\n\nNew since testers' last update:\n\n${changes.map((change) => `- ${change}`).join("\n")}\n`
  );
};

export const giveTesters = async (
  deps: UpdateReleaseDependencies,
  input: { readonly directory: string }
): Promise<void> => {
  const { manifest, uploads } = Schema.decodeUnknownSync(exportedUpdateSchema)(
    readFileSync(path.join(input.directory, "update.json"), "utf-8")
  );
  const published = verified(
    publishedUpdate(manifest, deps.sign()),
    deps.verify
  );
  await store(deps, {
    _tag: "Publish",
    stage: "prod",
    audience: "testers",
    runtimeVersion: manifest.runtimeVersion,
    revision: manifest.extra.revision,
    summary: `update ${manifest.id}`,
    record: encodePublishedUpdate(published),
    uploads: uploads.map((upload) => ({
      ...upload,
      path: path.resolve(input.directory, upload.hash),
    })),
  });
  await checkLiveUpdate({
    origin: PRODUCTION_ORIGIN,
    runtimeVersion: manifest.runtimeVersion,
    audience: "testers",
    expected: expectedAnswer(published),
    verify: deps.verify,
    fetch: deps.fetch,
  });
  deps.summarize(
    `### Testers have update ${manifest.id.slice(0, 8)}\n\nQuit the TestFlight app fully and open it twice: the first launch downloads the update, the second runs it. If it works, approve **Everyone**.\n`
  );
};

export const giveEveryone = async (
  deps: UpdateReleaseDependencies,
  input: { readonly updateId: string; readonly runtimeVersion: string }
): Promise<void> => {
  const { updateId, runtimeVersion } = input;
  await store(deps, {
    _tag: "Promote",
    stage: "prod",
    runtimeVersion,
    updateId,
  });
  const now = await live(deps, runtimeVersion, "everyone");
  if (
    now.kind !== "update" ||
    now.updateId !== updateId ||
    !now.signatureVerifies
  ) {
    throw new Error(`Everyone does not get update ${updateId} yet.`);
  }
  deps.summarize(
    `### Everyone gets update ${updateId.slice(0, 8)}\n\nEach phone downloads it on one launch and runs it from the next.\n`
  );
};

export const rollBack = async (
  deps: UpdateReleaseDependencies,
  input: { readonly audience: UpdateAudience; readonly build: number }
): Promise<void> => {
  const { audience } = input;
  const build = deps.builds.find((released) => released.build === input.build);
  if (build === undefined) {
    throw new Error(
      `Build ${input.build} is not a released build. Choose one of ${deps.builds.map(buildName).join(", ")}.`
    );
  }
  const { runtimeVersion } = build;
  const current = await live(deps, runtimeVersion, audience);
  if (current.kind !== "update") {
    throw new Error(
      `${buildName(build)} has no update to roll back: its phones already run the JavaScript it shipped with.`
    );
  }
  const published = verified(
    publishedRollBack(deps.steps.now(), deps.sign()),
    deps.verify
  );
  await store(deps, {
    _tag: "Publish",
    stage: "prod",
    audience,
    runtimeVersion,
    revision: build.revision,
    summary: "roll back to the JavaScript each build shipped with",
    record: encodePublishedUpdate(published),
    uploads: [],
  });
  await checkLiveUpdate({
    origin: PRODUCTION_ORIGIN,
    runtimeVersion,
    audience,
    expected: expectedAnswer(published),
    verify: deps.verify,
    fetch: deps.fetch,
  });
  deps.summarize(
    `### ${audience === "testers" ? "Testers" : "Everyone"} on ${buildName(build)} rolled back\n\nPhones return to the JavaScript the build shipped with.\n`
  );
};

/** What a change must touch to change the app's JavaScript. */
const APP_SOURCE = [
  "apps/mobile/app",
  "apps/mobile/src",
  "apps/mobile/assets",
  "packages/client",
  "packages/contracts",
  "packages/planning-center-models",
  "bun.lock",
];

const main = async (): Promise<void> => {
  assertPinnedBun(process.versions.bun ?? "", rootPackage.packageManager);
  const { env } = process;
  const { sha } = runIdentityFromEnv(env);
  const setting = (name: string): string => {
    const value = env[name] ?? "";
    if (value === "") {
      throw new Error(`${name} must be set.`);
    }
    return value;
  };
  // Only GitHub's jobs load Bun's S3 client; tests run on Node.
  const { updateBucket } = await import("./update-bucket");
  const deps: UpdateReleaseDependencies = {
    steps: exportSteps,
    exported: (file) => path.resolve("apps/mobile", file),
    builds: releasedBuilds,
    servedRevision: async () => await readVersion(WORKER_ORIGIN),
    changesSince: (revision) => {
      const log = spawnSync(
        "git",
        ["log", "--format=%s", `${revision}..HEAD`, "--", ...APP_SOURCE],
        { encoding: "utf-8" }
      );
      if (log.status !== 0) {
        throw new Error(`git log failed: ${log.stderr.trim()}`);
      }
      return log.stdout.split("\n").filter((line) => line !== "");
    },
    bucket: () =>
      updateBucket({
        endpoint:
          "https://984b82870acd18daf8bda97bad966b38.r2.cloudflarestorage.com",
        bucket: "pcobooster-prod-mobile-updates",
        accessKeyId: setting("UPDATES_BUCKET_ACCESS_KEY_ID"),
        secretAccessKey: setting("UPDATES_BUCKET_SECRET_ACCESS_KEY"),
      }),
    sign: () => signerFromEnvironment(env),
    verify: verifierFromCertificate(readFileSync(CERTIFICATE_PATH, "utf-8")),
    fetch: throughWorker(fetch),
    summarize: (markdown) => {
      process.stdout.write(markdown);
      appendFileSync(setting("GITHUB_STEP_SUMMARY"), markdown);
    },
    output: (name, value) => {
      appendFileSync(setting("GITHUB_OUTPUT"), `${name}=${value}\n`);
    },
  };
  const [command, first = "", second = ""] = process.argv.slice(2);
  if (command === "prepare") {
    await prepare(deps, { env, revision: sha, directory: first });
  } else if (command === "testers") {
    await giveTesters(deps, { directory: first });
  } else if (command === "everyone") {
    await giveEveryone(deps, { updateId: first, runtimeVersion: second });
  } else if (
    command === "rollback" &&
    (first === "testers" || first === "everyone")
  ) {
    const newest = releasedBuilds.at(-1)?.build ?? 0;
    await rollBack(deps, {
      audience: first,
      build: second === "" ? newest : Number(second),
    });
  } else {
    throw new Error(
      "Usage: update-release.ts prepare|testers|everyone|rollback"
    );
  }
};

if (import.meta.main) {
  await main();
}
