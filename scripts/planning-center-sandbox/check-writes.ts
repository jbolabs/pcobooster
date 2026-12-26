/**
 * `bun run sandbox:check-writes` rehearses the list on the stand-in church. With `--sandbox` it
 * runs on the real sandbox organization. See docs/planning-center-sandbox.md#checking-writes.
 */
import { createInterface } from "node:readline/promises";

import { readKeychain } from "../secrets/keychain";
import { runWriteCheck } from "./write-check/run";
import type { Outcome } from "./write-check/run";
import { makeStandIn, standInViewer } from "./write-check/stand-in";

const REAL_SPACING_MS = 250;
const args = new Set(process.argv.slice(2));
const known = new Set([
  "--sandbox",
  "--apple-review-is-over",
  "--signups",
  "--viewer",
]);
const unknown = [...args].filter((arg) => !known.has(arg));
if (unknown.length > 0) {
  throw new Error(`Unknown option: ${unknown.join(", ")}`);
}
const real = args.has("--sandbox");
if (real && !args.has("--apple-review-is-over")) {
  throw new Error(
    "Apple reviews the iPhone app with this church. Once no review is open, add --apple-review-is-over."
  );
}

const labels = {
  passed: "PASS",
  failed: "FAIL",
  answered: "ANSWER",
  skipped: "SKIP",
} as const;

const line = ({ name, result }: Outcome): string => {
  const details = {
    passed: () => "",
    failed: () => ("why" in result ? result.why : ""),
    answered: () => ("answer" in result ? result.answer : ""),
    skipped: () => ("reason" in result ? result.reason : ""),
  }[result.kind]();
  const label = labels[result.kind].padEnd(8);
  return details === ""
    ? `${label}${name}\n`
    : `${label}${name}\n        ${details}\n`;
};

const waitForPerson = async (instruction: string): Promise<void> => {
  const prompt = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  await prompt.question(`\n${instruction}\nPress Enter when it is done. `);
  prompt.close();
};

const readCredentials = async (scope: "sandbox" | "sandbox-viewer") => {
  const saved = await readKeychain(scope);
  const applicationId = saved.PLANNING_CENTER_CLIENT ?? "";
  const secret = saved.PLANNING_CENTER_PAT ?? "";
  if (applicationId === "" || secret === "") {
    throw new Error(`Missing Planning Center credentials for ${scope}.`);
  }
  return { applicationId, secret };
};

process.stdout.write(
  real
    ? "Checking writes on the sandbox church.\n\n"
    : "Rehearsal on a made-up church. Its ANSWER lines are assumptions, not facts.\n\n"
);
const readViewer = async () => {
  if (!real) {
    return standInViewer;
  }
  return args.has("--viewer") ? await readCredentials("sandbox-viewer") : null;
};
const standIn = makeStandIn();
const turnOnStandInSignups = async (): Promise<void> => {
  standIn.turnOnSignups();
  await Promise.resolve();
};
const signupPause = args.has("--signups") ? waitForPerson : null;
const { outcomes } = await runWriteCheck({
  credentials: real
    ? await readCredentials("sandbox")
    : { applicationId: "stand-in", secret: "stand-in" },
  viewerCredentials: await readViewer(),
  transport: real ? globalThis.fetch : standIn.fetch,
  spacingMs: real ? REAL_SPACING_MS : 0,
  pause: real ? signupPause : turnOnStandInSignups,
  report: (outcome) => {
    process.stdout.write(line(outcome));
  },
});
const count = (kind: Outcome["result"]["kind"]): number =>
  outcomes.filter(({ result }) => result.kind === kind).length;
process.stdout.write(
  `\n${count("passed")} passed, ${count("failed")} failed, ${count("answered")} answered, ${count("skipped")} skipped\n`
);
process.exit(count("failed") === 0 ? 0 : 1);
