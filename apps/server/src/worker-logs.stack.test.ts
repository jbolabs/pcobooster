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

test(
  "logs a request’s outcome as one structured line",
  Effect.gen(function* oneLinePerRequest() {
    const { url } = yield* stack;
    const requestId = `log-line-${crypto.randomUUID()}`;
    yield* Test.executeWhenReady(HttpClientRequest.get(`${url}/health`));
    yield* Effect.promise(
      async () =>
        await fetch(`${url}/api/v1/health`, {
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

    const lines = loggedObjects().filter((line) => line.includes(requestId));
    assert.strictEqual(lines.length, 1);
    for (const field of [
      "message: 'rpc'",
      "procedure: 'health.get'",
      `requestId: '${requestId}'`,
      "status: 200",
    ]) {
      assert.include(lines[0], field);
    }
  }),
  { timeout: 60_000 }
);
