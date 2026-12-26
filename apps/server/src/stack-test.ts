/** What every test that runs the API Worker under Alchemy's local runtime sets up first. */
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";

import * as Alchemy from "alchemy";
import { Effect, Schema } from "effect";

/** Asks the OS for a free port rather than sharing fixed ones across worktrees. */
export const availablePort = async (): Promise<number> => {
  await using server = createServer();
  const listening = once(server, "listening");
  server.listen(0, "127.0.0.1");
  await listening;
  return Schema.decodeUnknownSync(Schema.Struct({ port: Schema.Int }))(
    server.address()
  ).port;
};

/** Settings the API reads in a local stage; fictional, since nothing here reaches Planning Center. */
const testSettings = {
  BETTER_AUTH_SECRET: "stack-test-secret-that-is-long-enough-000",
  PLANNING_CENTER_OAUTH_CLIENT_ID: "stack-test-client",
  PLANNING_CENTER_OAUTH_CLIENT_SECRET: "stack-test-client-secret",
  // Alchemy resolves Cloudflare credentials even for local providers. Fictional values keep the
  // test secretless in CI and guarantee it can never reach a real account.
  CLOUDFLARE_ACCOUNT_ID: "00000000000000000000000000000000",
  CLOUDFLARE_API_TOKEN: "stack-test-never-reaches-cloudflare",
};

export const applyStackTestSettings = (
  settings: Readonly<Record<string, string>>
): void => {
  Object.assign(process.env, testSettings, settings);
  // `Drizzle.Schema` resolves the schema and migrations from the working directory, as it does
  // under `alchemy dev` at the repository root; Turborepo runs this package's tests from here.
  process.chdir(path.resolve(import.meta.dirname, "../../.."));
};

/**
 * Runs a deploy on its own Alchemy directory. The sidecar reads this context too. Its
 * D1/KV/workflow SQLite files cannot share the main checkout's local state or another test's.
 */
export const withIsolatedState = <Value, Failure, Services>(
  deployment: Effect.Effect<Value, Failure, Services>
) =>
  Effect.gen(function* isolatedState() {
    const directory = yield* Effect.acquireRelease(
      Effect.sync(() => {
        const parent = path.resolve(".alchemy/tests");
        mkdirSync(parent, { recursive: true });
        return mkdtempSync(path.join(parent, "api-stack-"));
      }),
      (root) =>
        Effect.sync(() => {
          rmSync(root, { recursive: true, force: true });
        })
    );
    return yield* deployment.pipe(
      Effect.updateService(Alchemy.AlchemyContext, (context) => ({
        ...context,
        dotAlchemy: directory,
      }))
    );
  });
