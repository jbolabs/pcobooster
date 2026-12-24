/**
 * Copies the iOS release keys from this Mac's Keychain into the GitHub environments whose jobs
 * use them: `bun run ios:release-keys`. Run it after `infra:deploy` creates the environments, and
 * again after changing a key.
 *
 * Alchemy owns those environments but not these values: it would keep a readable copy in the
 * shared state store, which preview deploys can reach. GitHub never shows a stored secret again.
 */
import { spawnSync } from "node:child_process";

import { Option, Schema } from "effect";

import { readKeychain } from "./keychain";
import type { SecretScope } from "./manifest";

export const IOS_RELEASE_ENVIRONMENTS = [
  "ios-testers",
  "ios-everyone",
] as const;
export type IosReleaseEnvironment = (typeof IOS_RELEASE_ENVIRONMENTS)[number];

const REPOSITORY = "jbolabs/pcobooster";

/**
 * Builds and updates are signed for testers. Giving everyone an update testers tried signs nothing,
 * but rolling everyone back signs that instruction.
 */
export const releaseKeyScopes: Record<
  IosReleaseEnvironment,
  readonly SecretScope[]
> = {
  "ios-testers": ["mobile-updates", "apple", "ios-signing"],
  "ios-everyone": ["mobile-updates"],
};

const decodeEnvironment = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      protection_rules: Schema.Array(Schema.Struct({ type: Schema.String })),
      deployment_branch_policy: Schema.NullOr(
        Schema.Struct({ custom_branch_policies: Schema.Boolean })
      ),
    })
  )
);

/** Whether GitHub holds every job in this environment for an approval, and only runs `main`. */
export const waitsForApproval = (reply: string): boolean => {
  const environment = decodeEnvironment(reply);
  return (
    Option.isSome(environment) &&
    environment.value.deployment_branch_policy?.custom_branch_policies ===
      true &&
    environment.value.protection_rules.some(
      (rule) => rule.type === "required_reviewers"
    )
  );
};

const gh = (args: readonly string[], input?: string): string => {
  const result = spawnSync("gh", args, { encoding: "utf-8", input });
  if (result.status !== 0) {
    throw new Error(`gh ${args[0]} failed: ${result.stderr.trim()}`);
  }
  return result.stdout;
};

const main = async (): Promise<void> => {
  // Every environment is checked before any key is stored.
  for (const environment of IOS_RELEASE_ENVIRONMENTS) {
    const reply = gh([
      "api",
      `repos/${REPOSITORY}/environments/${environment}`,
    ]);
    if (!waitsForApproval(reply)) {
      throw new Error(
        `GitHub does not hold ${environment} for an approval on main. Run infra:deploy first; no key was stored.`
      );
    }
  }
  for (const environment of IOS_RELEASE_ENVIRONMENTS) {
    for (const scope of releaseKeyScopes[environment]) {
      // One Keychain prompt at a time.
      // oxlint-disable-next-line no-await-in-loop
      const values = await readKeychain(scope);
      for (const [name, value] of Object.entries(values)) {
        gh(
          ["secret", "set", name, "--env", environment, "--repo", REPOSITORY],
          value
        );
        process.stdout.write(`Stored ${name} in ${environment}.\n`);
      }
    }
  }
};

if (import.meta.main) {
  await main();
}
