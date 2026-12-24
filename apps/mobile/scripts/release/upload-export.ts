/**
 * From a signed export to a build Apple has processed: the signed-export gate, a last look at App
 * Store Connect, one upload, and the wait for `VALID`. `testflight.ts` runs it on a person's Mac
 * and `ci-testflight.ts` on GitHub; each decides how the export is made and who confirms it.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { APP_VERSION } from "../version";
import { buildState, findAppId, makeAscClient, takenBuildNumbers } from "./asc";
import type { AscKey, BuildState } from "./asc";
import { makeAltoolUploader } from "./ci-adapters";
import type { UploadReceipt } from "./ci-adapters";
import {
  PREBUILT_FRAMEWORKS_WITHOUT_DSYMS,
  parseBuildNumber,
  processingOutcome,
  stillUnused,
} from "./release-rules";
import {
  assertUnchanged,
  runCommand,
  verifySignedExport,
} from "./signed-export";
import type { ArtifactIdentity } from "./signed-export";

const BUNDLE_ID = "com.pcobooster.ios";
const TEAM_ID = "6C46GY4Z38";
const MINUTE_MS = 60_000;

export const PROCESSING_WAIT = {
  timeoutMs: 30 * MINUTE_MS,
  intervalMs: MINUTE_MS,
} as const;

/** The build number and revision `release-ios.sh` stamped beside its archive. */
export interface ExportedBuild {
  readonly build: number;
  readonly revision: string;
}

export interface UploadDependencies {
  readonly verifyExport: (build: number, revision: string) => ArtifactIdentity;
  /**
   * Build numbers App Store Connect has, apart from the `AWAITING_UPLOAD` record this release's
   * own export created for `build`.
   */
  readonly appStoreConnectBuilds: (build: number) => Promise<readonly number[]>;
  /** Whether a person confirms the upload of this build. */
  readonly confirm: (identity: ArtifactIdentity) => Promise<boolean>;
  readonly assertUnchanged: (identity: ArtifactIdentity) => void;
  readonly upload: (identity: ArtifactIdentity) => Promise<UploadReceipt>;
  readonly buildState: (build: number) => Promise<BuildState | null>;
  readonly sleep: (ms: number) => Promise<void>;
  readonly now: () => Date;
  readonly log: (line: string) => void;
}

export interface UploadOptions {
  readonly timeoutMs: number;
  readonly intervalMs: number;
}

export type UploadStatus = "processed" | "failed" | "unknown";

export interface UploadResult extends ExportedBuild {
  readonly status: UploadStatus;
  readonly receipt: UploadReceipt;
  readonly state: BuildState | null;
}

const awaitValid = async (
  deps: UploadDependencies,
  build: number,
  options: UploadOptions
): Promise<{ status: UploadStatus; state: BuildState | null }> => {
  const deadline = deps.now().getTime() + options.timeoutMs;
  for (;;) {
    // Each read decides whether to wait for the next.
    // oxlint-disable-next-line no-await-in-loop
    const state = await deps.buildState(build);
    const outcome = processingOutcome(state, build, APP_VERSION);
    deps.log(
      `Build ${build}: ${state?.processingState ?? "not listed by App Store Connect yet"}`
    );
    if (outcome !== "pending") {
      return { status: outcome, state };
    }
    if (deps.now().getTime() + options.intervalMs > deadline) {
      return { status: "unknown", state };
    }
    // oxlint-disable-next-line no-await-in-loop
    await deps.sleep(options.intervalMs);
  }
};

export const uploadExport = async (
  deps: UploadDependencies,
  { build, revision }: ExportedBuild,
  options: UploadOptions
): Promise<UploadResult> => {
  const identity = deps.verifyExport(build, revision);

  stillUnused(build, await deps.appStoreConnectBuilds(build));
  if (!(await deps.confirm(identity))) {
    throw new Error(`Build ${build} was not confirmed. Nothing was uploaded.`);
  }
  deps.assertUnchanged(identity);
  deps.log(`==> Uploading pcobooster.com ${APP_VERSION} (${build})`);
  let receipt: UploadReceipt;
  try {
    receipt = await deps.upload(identity);
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    throw new Error(
      `The upload of build ${build} failed or was interrupted (${why}). Apple may still have it: check \`ios:release:status ${build}\`. Never retry this number; a new release takes the next one.`,
      { cause: error }
    );
  }
  deps.log(
    `==> Uploaded; waiting for App Store Connect to process build ${build}`
  );
  const processed = await awaitValid(deps, build, options);
  return { build, revision, receipt, ...processed };
};

const mobile = path.resolve(import.meta.dirname, "../..");
const repo = path.resolve(mobile, "../..");
export const releaseOutput = path.join(mobile, "build/release");

export const readExported = (): ExportedBuild => ({
  build: parseBuildNumber(
    readFileSync(path.join(releaseOutput, "build-number"), "utf-8").trim()
  ),
  revision: readFileSync(path.join(releaseOutput, "revision"), "utf-8").trim(),
});

/** The real gate, App Store Connect, and uploader; the caller supplies who confirms. */
export const uploadDependencies = async (
  key: AscKey,
  confirm: UploadDependencies["confirm"]
): Promise<UploadDependencies> => {
  const client = makeAscClient(key);
  const appId = await findAppId(client, BUNDLE_ID);
  return {
    verifyExport: (build, revision) =>
      verifySignedExport({
        repo,
        out: releaseOutput,
        expected: {
          bundleId: BUNDLE_ID,
          version: APP_VERSION,
          build,
          teamId: TEAM_ID,
          sourceSha: revision,
        },
        hermesEvidence: path.join(
          mobile,
          "build/hermes-gate/runs",
          revision,
          "evidence.json"
        ),
        smoke: {
          dir: path.join(mobile, ".captures/release-smoke", revision),
          app: path.join(
            mobile,
            "build/derived/Build/Products/Release-iphonesimulator/PCOBooster.app"
          ),
        },
        frameworksWithoutDsyms: PREBUILT_FRAMEWORKS_WITHOUT_DSYMS,
        run: runCommand,
      }),
    appStoreConnectBuilds: async (build) =>
      await takenBuildNumbers(client, appId, build),
    confirm,
    assertUnchanged: (identity) => {
      assertUnchanged(releaseOutput, identity);
    },
    upload: makeAltoolUploader({
      run: runCommand,
      key,
      appId,
      out: releaseOutput,
    }),
    buildState: async (build) => await buildState(client, appId, build),
    sleep: async (ms) => {
      await sleep(ms);
    },
    now: () => new Date(),
    log: (line) => {
      console.error(line);
    },
  };
};

/** What to tell the person when the build is not usable yet, or null when it is. */
export const processingProblem = ({
  build,
  status,
}: Pick<UploadResult, "build" | "status">): string | null => {
  if (status === "processed") {
    return null;
  }
  return status === "failed"
    ? `App Store Connect failed to process build ${build}.`
    : `Build ${build} is not VALID yet. Check later with \`ios:release:status ${build}\`; do not upload it again.`;
};
