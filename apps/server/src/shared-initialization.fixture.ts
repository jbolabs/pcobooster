/**
 * A Worker that shares a slow initialization across requests, then reads each request's own
 * body. `?share=cached` shares it with `Effect.cached`; `?share=across-requests` with
 * `cachedAcrossRequests`; `?share=not-kept-alive` with it, but loses the run when the request that
 * started it ends. Bundled into workerd by `shared-initialization.test.ts`.
 */
import { Context, Effect } from "effect";

import {
  cachedAcrossRequests,
  cachedAcrossRequestsBy,
} from "./shared-initialization";

interface ExecutionContext {
  readonly waitUntil: (work: Promise<void>) => void;
}
class Execution extends Context.Service<Execution, ExecutionContext>()(
  "@pcobooster/server/fixture/Execution"
) {}

const keepAlive = (work: Effect.Effect<void>) =>
  Execution.pipe(
    Effect.flatMap((execution) =>
      Effect.sync(() => {
        execution.waitUntil(Effect.runPromise(work));
      })
    )
  );

const initialize = Effect.sleep("200 millis").pipe(Effect.as("app"));
const shared = new Map<string, Effect.Effect<string, never, Execution>>();
interface FixtureBindings {
  readonly ROTATING_SECRET: { readonly get: () => Promise<string> };
}
let clock = 0;
let builds = 0;
let rotatingServer:
  | Effect.Effect<
      { readonly credential: string; readonly generation: number },
      never,
      Execution
    >
  | undefined;

const serverFor = (environment: FixtureBindings) => {
  rotatingServer ??= Effect.runSync(
    Effect.gen(function* setupRotation() {
      const read = yield* cachedAcrossRequests(
        Effect.promise(async () => await environment.ROTATING_SECRET.get()),
        { ttlMs: 100, now: () => clock, keepAlive }
      );
      return yield* cachedAcrossRequestsBy(
        read,
        (credential) =>
          Effect.sync(() => {
            builds += 1;
            return { credential, generation: builds };
          }).pipe(Effect.delay("20 millis")),
        (left, right) => left === right,
        { keepAlive }
      );
    })
  );
  return rotatingServer;
};

const shareFor = (mode: string): Effect.Effect<string, never, Execution> => {
  const existing = shared.get(mode);
  if (existing !== undefined) {
    return existing;
  }
  // Created in a request: workerd forbids timers and I/O in the global scope.
  const created = Effect.runSync(
    mode === "cached"
      ? Effect.cached(initialize)
      : cachedAcrossRequests(
          initialize,
          mode === "not-kept-alive"
            ? { keepAlive: () => Effect.void, waitMs: 500 }
            : { keepAlive }
        )
  );
  shared.set(mode, created);
  return created;
};

export default {
  fetch: async (
    request: Request,
    environment: FixtureBindings,
    execution: ExecutionContext
  ): Promise<Response> =>
    await Effect.runPromise(
      Effect.gen(function* handle() {
        const url = new URL(request.url);
        if (url.pathname === "/rotation") {
          clock = Number(url.searchParams.get("clock") ?? "0");
          const server = yield* serverFor(environment);
          const body = yield* Effect.promise(async () => await request.text());
          return Response.json({ ...server, body });
        }
        const app = shareFor(url.searchParams.get("share") ?? "");
        if (url.searchParams.has("leave")) {
          // Local workerd does not cancel a disconnected request, so this one ends on its own.
          return yield* Effect.raceFirst(
            app.pipe(Effect.as(new Response("stayed"))),
            Effect.sleep("100 millis").pipe(
              Effect.as(new Response("left early"))
            )
          );
        }
        yield* app;
        const body = yield* Effect.promise(async () => await request.text());
        return new Response(body);
      }).pipe(Effect.provideService(Execution, execution))
    ),
};
