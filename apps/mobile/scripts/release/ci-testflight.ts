/**
 * Signs and uploads the iPhone build the "iOS release" workflow's build job archived, then waits
 * for App Store Connect to process it: `bun run scripts/release/ci-testflight.ts`.
 *
 * It runs in the `ios-testers` environment, so Jake's approval on GitHub is the confirmation. The
 * archive arrives finished: this job compiles nothing, and `release-ios.sh` refuses it unless it
 * is exactly this revision's.
 */
import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

import rootPackage from "../../../../package.json" with { type: "json" };
import { APP_VERSION } from "../version";
import { ascKeyFromEnv } from "./asc";
import { assertPinnedBun } from "./release-rules";
import {
  PROCESSING_WAIT,
  processingProblem,
  readExported,
  releaseOutput,
  uploadDependencies,
  uploadExport,
} from "./upload-export";
import type { UploadResult } from "./upload-export";

/** The run's summary: what reached TestFlight, and the entry that lets updates reach it. */
export const releaseSummary = (
  {
    build,
    revision,
    status,
  }: Pick<UploadResult, "build" | "revision" | "status">,
  version: string,
  runtimeVersion: string
): string => {
  const outcome =
    processingProblem({ build, status }) ??
    `Build ${version} (${build}) is in TestFlight.`;
  if (status === "failed") {
    return `${outcome}\n`;
  }
  const entry = JSON.stringify(
    { version, build, revision, runtimeVersion },
    null,
    2
  );
  return `${outcome}

Add it to \`apps/mobile/released-builds.json\`, so updates can reach it:

\`\`\`json
${entry}
\`\`\`
`;
};

const main = async (): Promise<void> => {
  assertPinnedBun(process.versions.bun ?? "", rootPackage.packageManager);
  const key = ascKeyFromEnv(process.env);
  if (key === null) {
    throw new Error("An App Store Connect key is required.");
  }
  const signed = spawnSync(
    "bash",
    ["scripts/release-ios.sh", "--no-upload", "--skip-build"],
    {
      cwd: path.resolve(import.meta.dirname, "../.."),
      stdio: "inherit",
      env: { ...process.env, PCOB_RELEASE_SIGNING: "api-key" },
    }
  );
  if (signed.status !== 0) {
    throw new Error("The signed export failed. Nothing was uploaded.");
  }
  const result = await uploadExport(
    await uploadDependencies(key, async () => await Promise.resolve(true)),
    readExported(),
    PROCESSING_WAIT
  );
  const runtimeVersion = readFileSync(
    path.join(releaseOutput, "runtime-version"),
    "utf-8"
  ).trim();
  const summary = releaseSummary(result, APP_VERSION, runtimeVersion);
  process.stdout.write(summary);
  const { env }: { env: Readonly<Record<string, string | undefined>> } =
    process;
  const file = env.GITHUB_STEP_SUMMARY ?? "";
  if (file !== "") {
    appendFileSync(file, summary);
  }
  if (result.status !== "processed") {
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
