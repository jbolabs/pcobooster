/**
 * What the API Worker itself prints. The transport fixture brings its own logger, so only the
 * real Worker shows whether a request's outcome is one structured line, which Workers Logs
 * indexes, or a row per field, which it cannot search by request.
 */
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Drizzle from "@alchemy.run/drizzle";
import * as Test from "@alchemy.run/test/Vitest";
import { assert } from "@effect/vitest";
import * as Alchemy from "alchemy";
import * as State from "alchemy/State";
import { Effect, Layer, Logger, Schedule } from "effect";
import * as HttpClientRequest from "effect/http/HttpClientRequest";

import {
  availablePort,
  applyStackTestSettings,
  withIsolatedState,
} from "./stack-test";
import Api from "./worker";

applyStackTestSettings({ TEST_API_PORT: String(await availablePort()) });

const providers = Layer.mergeAll(Cloudflare.providers(), Drizzle.providers());

const ApiStack = Alchemy.Stack(
  "pcobooster-api-logs-test",
  { providers, state: State.inMemoryState() },
  Effect.gen(function* apiAlone() {
    const api = yield* Api;
    return { url: api.url };
  })
);

const { test, beforeAll, deploy } = Test.make({
  providers,
  state: State.inMemoryState(),
  stage: "test",
  dev: true,
  // In this process, so the Worker's output reaches `recordPrinted`.
  sidecar: false,
});

const printed: string[] = [];
const recordPrinted = Logger.layer([
  Logger.make(({ message }) => {
    printed.push([message].flat().map(String).join(" "));
  }),
]);

const stack = beforeAll(
  withIsolatedState(deploy(ApiStack)).pipe(Effect.provide(recordPrinted)),
  { timeout: 180_000 }
);

/** Each object the Worker logged, as workerd prints it: braces on lines of their own. */
const loggedObjects = (): string[] =>
  printed.join("\n").match(/^\{\n[\s\S]*?\n\}$/gmu) ?? [];

/** Sends one request and answers its status with every object the Worker logged about it. */
const loggedAbout = (url: string | undefined, route: string) =>
  Effect.gen(function* sendAndRead() {
    const requestId = `log-line-${crypto.randomUUID()}`;
    const response = yield* Effect.promise(
      async () =>
        await fetch(`${url}${route}`, {
          headers: {
            "x-pcobooster-client": "web;api=2",
            "x-request-id": requestId,
          },
        })
    );
    // Output arrives after the answer does.
    yield* Effect.sync(() => printed.join("\n").includes(requestId)).pipe(
      Effect.repeat({
        until: (arrived) => arrived,
        schedule: Schedule.spaced("50 millis"),
      }),
      Effect.andThen(Effect.sleep("200 millis")),
      Effect.timeout("10 seconds")
    );
    return {
      status: response.status,
      body: yield* Effect.promise(async () => await response.text()),
      lines: loggedObjects().filter((line) => line.includes(requestId)),
    };
  });

test(
  "logs a request’s outcome as one structured line",
  Effect.gen(function* oneLinePerRequest() {
    const { url } = yield* stack;
    yield* Test.executeWhenReady(HttpClientRequest.get(`${url}/health`));
    const { lines } = yield* loggedAbout(url, "/api/v1/health");

    assert.strictEqual(lines.length, 1);
    for (const field of [
      "message: 'rpc'",
      "procedure: 'health.get'",
      "status: 200",
    ]) {
      assert.include(lines[0], field);
    }
  }),
  { timeout: 60_000 }
);

test(
  "logs a request that fails in the shared startup, and answers a fault clients read",
  Effect.gen(function* startupFailure() {
    yield* stack;
    // Redeploys the Worker with a blank secret, which its server refuses, so every request from
    // here on fails before any procedure starts.
    applyStackTestSettings({
      BETTER_AUTH_SECRET: " ",
      TEST_API_PORT: String(yield* Effect.promise(availablePort)),
    });
    const { url } = yield* withIsolatedState(deploy(ApiStack)).pipe(
      Effect.provide(recordPrinted)
    );
    const { status, body, lines } = yield* loggedAbout(url, "/api/v1/health");

    assert.strictEqual(status, 500);
    assert.include(body, "InternalError");
    assert.strictEqual(lines.length, 1);
    for (const field of [
      "message: 'rpc'",
      "procedure: 'health.get'",
      "status: 500",
      "Invalid API Worker settings",
    ]) {
      assert.include(lines[0], field);
    }
  }),
  { timeout: 60_000 }
);
