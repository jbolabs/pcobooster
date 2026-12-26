/**
 * `bun run pc:check-addresses` asks the real Planning Center for every address the API reads,
 * once, and fails when it redirects or refuses one. Read only; see `read-addresses.ts`.
 */
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";

import { readAddresses } from "./planning-center-addresses/read-addresses";

const applicationId = process.env.PLANNING_CENTER_CLIENT;
const secret = process.env.PLANNING_CENTER_PAT;
if (!isNonEmptyString(applicationId) || !isNonEmptyString(secret)) {
  throw new Error("Set PLANNING_CENTER_CLIENT and PLANNING_CENTER_PAT");
}
const readings = await readAddresses(
  `Basic ${Buffer.from(`${applicationId}:${secret}`).toString("base64")}`,
  globalThis.fetch
);
for (const { address, result } of readings) {
  const line = {
    answered: () => "OK     ",
    refused: () => `${"status" in result ? result.status : ""}    `,
    skipped: () => "SKIP   ",
  }[result.kind]();
  const reason =
    result.kind === "skipped" ? `  (found no ${result.missing})` : "";
  process.stdout.write(`${line}${address}${reason}\n`);
}
const refused = readings.filter(({ result }) => result.kind === "refused");
process.stdout.write(
  `\n${readings.length} addresses, ${refused.length} refused\n`
);
process.exitCode = refused.length === 0 ? 0 : 1;
