/**
 * Runs the Effect team's type-aware checks (`@effect/tsgo`) over every app and package that uses
 * Effect.
 * They catch what `tsc` and Oxlint cannot see: an Effect nobody runs, a promise that outlives the
 * fiber waiting on it, a `try`/`catch` that never catches a typed failure.
 *
 * Run through `bunx` at a pinned version rather than installed: the package carries over 300 MB
 * of compilers, which only this check needs.
 */
import { execFile } from "node:child_process";

const EFFECT_TSGO = "@effect/tsgo@0.79.0";

const projects = [
  "apps/mobile/tsconfig.json",
  "apps/server/tsconfig.json",
  "apps/web/tsconfig.json",
  "packages/analytics/tsconfig.json",
  "packages/api/tsconfig.json",
  "packages/client/tsconfig.json",
  "packages/contracts/tsconfig.json",
  "packages/planning-center-models/tsconfig.json",
] as const;

/** Each rule names a likely bug, not a preference; every other rule is ignored. */
const rules = [
  "abortControllerInEffect",
  "anyUnknownInErrorContext",
  "catchUnfailableEffect",
  "duplicatePackage",
  "effectInFailure",
  "effectInVoidSuccess",
  "floatingEffect",
  "floatingEffectInVitest",
  "globalConsoleInEffect",
  "globalFetchInEffect",
  "globalRandomInEffect",
  "globalTimersInEffect",
  "layerMergeAllWithDependencies",
  "leakingRequirements",
  "lazyPromiseInEffectSync",
  "missingEffectContext",
  "missingEffectError",
  "missingLayerContext",
  "missingStarInYieldEffectGen",
  "outdatedApi",
  "promiseAllInEffect",
  "promiseInEffectSuccess",
  "promiseRaceInEffect",
  "runEffectInsideEffect",
  "tryCatchInEffectGen",
  "unsafeEffectTypeAssertion",
] as const;

/** Errors by default, but its fix, a bare `return yield*`, breaks our `consistent-return` rule. */
const rulesOff = ["missingReturnYieldStar"] as const;

/** Tests call local servers directly and assert on failures of any type. */
const rulesOffInTests = [
  "anyUnknownInErrorContext",
  "globalFetchInEffect",
] as const;

const severities = (names: readonly string[], severity: "error" | "off") =>
  Object.fromEntries(names.map((name) => [name, severity]));

const config = JSON.stringify({
  name: "@effect/language-service",
  diagnosticSeverity: {
    ...severities(rules, "error"),
    ...severities(rulesOff, "off"),
  },
  overrides: [
    {
      include: ["**/*.test.ts", "**/*.test.tsx", "**/*.load.ts"],
      options: { diagnosticSeverity: severities(rulesOffInTests, "off") },
    },
  ],
});

/** The tool's report when it finds something or cannot run; null when the project is clean. */
const check = async (project: string): Promise<string | null> =>
  await new Promise((resolve) => {
    execFile(
      "bunx",
      [
        EFFECT_TSGO,
        "diagnostics",
        "--project",
        project,
        "--severity",
        "error",
        "--format",
        "text",
        "--lspconfig",
        config,
      ],
      (error, stdout, stderr) => {
        resolve(error === null ? null : `${project}\n${stdout}${stderr}`);
      }
    );
  });

const [first, ...rest] = projects;
// The first check downloads the tool, so the others find it cached.
const reports = [await check(first), ...(await Promise.all(rest.map(check)))];
const failures = reports.filter((report) => report !== null);
if (failures.length > 0) {
  process.stderr.write(failures.join("\n"));
  process.exitCode = 1;
}
