/**
 * Decide whether a deploy job for `main` still has anything to ship. Deploys of one stage run one
 * at a time, but runs for close merges can reach the queue out of order, so a job skips its
 * deploy only when the stage already serves a newer commit that contains its own. Being behind
 * the tip of `main` is no reason to skip: while merges keep landing, every job would be.
 *
 *   bun scripts/cloudflare/already-live.ts <origin>
 *
 * Reads `GITHUB_API_URL`, `GITHUB_REPOSITORY`, `GITHUB_SHA`, and `GH_TOKEN` (and staging's Access
 * service token, as `verify-deployment.ts` does), and writes `deploy=true` or `deploy=false` to
 * `GITHUB_OUTPUT`.
 */
import { appendFile } from "node:fs/promises";

import { Schema } from "effect";

import {
  readVersion,
  readWebVersion,
  withAccessServiceToken,
} from "./verify-deployment";

type Fetch = typeof fetch;

interface LiveContext {
  origin: string;
  apiUrl: string;
  repository: string;
  commit: string;
  token: string;
  /** Reads the deployed stage. */
  stageFetch?: Fetch;
  githubFetch?: Fetch;
}

const decodeComparison = Schema.decodeUnknownSync(
  Schema.Struct({ status: Schema.String })
);

const COMMIT_SHA = /^[0-9a-f]{40}$/u;
const NOT_FOUND = 404;

/** Whether `served` comes after `commit` and contains it. */
const isNewer = async (
  served: string | undefined,
  { apiUrl, repository, commit, token, githubFetch = fetch }: LiveContext
): Promise<boolean> => {
  if (served === undefined || !COMMIT_SHA.test(served)) {
    return false;
  }
  const response = await githubFetch(
    `${apiUrl}/repos/${repository}/compare/${commit}...${served}`,
    {
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${token}`,
        "x-github-api-version": "2022-11-28",
      },
    }
  );
  // A commit deployed by hand that GitHub never saw.
  if (response.status === NOT_FOUND) {
    return false;
  }
  if (!response.ok) {
    throw new Error(`GitHub compare answered ${response.status}`);
  }
  return decodeComparison(await response.json()).status === "ahead";
};

/** The newer commit both Workers already serve, or null when this commit must deploy. */
export const newerLiveCommit = async (
  context: LiveContext
): Promise<string | null> => {
  const { origin, stageFetch = fetch } = context;
  const [web, api] = await Promise.all([
    readWebVersion(origin, stageFetch),
    readVersion(origin, stageFetch),
  ]);
  const newer = await Promise.all([
    isNewer(web, context),
    isNewer(api, context),
  ]);
  return web !== undefined && newer.every(Boolean) ? web : null;
};

const requiredEnv = (name: string): string => {
  const value = process.env[name] ?? "";
  if (value === "") {
    throw new Error(`Set ${name}.`);
  }
  return value;
};

if (import.meta.main) {
  const [origin] = process.argv.slice(2);
  if (origin === undefined) {
    throw new Error("Usage: already-live.ts <origin>");
  }
  const newer = await newerLiveCommit({
    origin: origin.replace(/\/$/u, ""),
    apiUrl: requiredEnv("GITHUB_API_URL"),
    repository: requiredEnv("GITHUB_REPOSITORY"),
    commit: requiredEnv("GITHUB_SHA"),
    token: requiredEnv("GH_TOKEN"),
    stageFetch: withAccessServiceToken(fetch, process.env),
  });
  if (newer !== null) {
    process.stdout.write(
      `::notice::Nothing to deploy: ${origin} already serves ${newer}, which includes this commit.\n`
    );
  }
  await appendFile(requiredEnv("GITHUB_OUTPUT"), `deploy=${newer === null}\n`);
}
