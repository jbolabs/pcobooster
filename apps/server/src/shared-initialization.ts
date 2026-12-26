import { Effect, Exit, Option } from "effect";

/**
 * Keeps the request that calls it running until `work` ends, even if its caller disconnects; the
 * Worker's is `waitUntil`.
 */
export type KeepAlive<Services> = (
  work: Effect.Effect<void>
) => Effect.Effect<void, never, Services>;

export interface SharedRunOptions<Services> {
  readonly keepAlive: KeepAlive<Services>;
  /** How long a caller waits on another request's run before it starts its own. */
  readonly waitMs?: number;
}

const DEFAULT_WAIT_MS = 5000;

interface SharedRun<Key, A, E> {
  readonly key: Key;
  readonly exit: Promise<Exit.Exit<A, E>>;
  /** Callers may join until `expiresAt`: set once the run succeeds, and past once it is no use. */
  readonly lifetime: { expiresAt: number };
}

/**
 * Runs work once for every request that asks for the same key. The first caller starts it, on a
 * fiber of its own so that the caller's interruption does not stop it for the rest, and every
 * caller awaits a native Promise, which workerd settles in the caller's own I/O context.
 *
 * workerd ends a run's I/O with the request that started it. `keepAlive` holds that request open
 * when its caller disconnects. If the run is lost anyway, workerd rejects the wait or never
 * settles it, so a caller waits only so long and then starts its own.
 */
const makeSharedRuns = <Key, A, E, R, Services>(
  { keepAlive, waitMs = DEFAULT_WAIT_MS }: SharedRunOptions<Services>,
  equal: (left: Key, right: Key) => boolean,
  { ttlMs, now }: { readonly ttlMs: number; readonly now: () => number }
) => {
  let current: SharedRun<Key, A, E> | undefined;

  const start = (key: Key, self: Effect.Effect<A, E, R>) =>
    Effect.gen(function* startSharedRun() {
      const lifetime = { expiresAt: Number.POSITIVE_INFINITY };
      const exit = Effect.runPromiseExitWith(yield* Effect.context<R>())(
        self.pipe(
          Effect.onExit((result) =>
            Effect.sync(() => {
              // A failure is forgotten, so the next caller retries.
              lifetime.expiresAt = Exit.isSuccess(result)
                ? now() + ttlMs
                : Number.NEGATIVE_INFINITY;
            })
          )
        )
      );
      current = { key, exit, lifetime };
      const settled = Effect.promise(async () => await exit);
      yield* keepAlive(Effect.asVoid(settled));
      return yield* settled;
    });

  const joinable = (key: Key) =>
    current !== undefined &&
    now() < current.lifetime.expiresAt &&
    equal(key, current.key)
      ? current
      : undefined;

  return (key: Key, self: Effect.Effect<A, E, R>) =>
    Effect.gen(function* awaitSharedRun() {
      for (
        let joined = joinable(key);
        joined !== undefined;
        joined = joinable(key)
      ) {
        const { exit: running } = joined;
        const exit = yield* Effect.tryPromise(async () => await running).pipe(
          Effect.timeout(waitMs),
          Effect.option
        );
        if (Option.isSome(exit)) {
          return yield* exit.value;
        }
        joined.lifetime.expiresAt = Number.NEGATIVE_INFINITY;
      }
      return yield* yield* start(key, self);
    });
};

/**
 * `Effect.cached` for work an isolate shares across requests. It runs `self` once, with the
 * first caller's services, and gives every caller the same exit, so typed failures stay typed.
 *
 * `Effect.cached` cannot do this in workerd. Its latch resumes waiting fibers from the fiber
 * that finished, so they continue inside that request's I/O context and cannot read their own
 * request bodies (or they hang).
 */
export const cachedAcrossRequests = <A, E, R, Services>(
  self: Effect.Effect<A, E, R>,
  {
    ttlMs = Number.POSITIVE_INFINITY,
    now = Date.now,
    ...options
  }: SharedRunOptions<Services> & {
    readonly ttlMs?: number;
    readonly now?: () => number;
  }
): Effect.Effect<Effect.Effect<A, E, R | Services>> =>
  Effect.sync(() => {
    if (ttlMs <= 0 || Number.isNaN(ttlMs)) {
      throw new Error("Cache lifetime must be positive");
    }
    const share = makeSharedRuns<null, A, E, R, Services>(options, () => true, {
      ttlMs,
      now,
    });
    return share(null, self);
  });

/** Share initialization for one resolved configuration; a changed configuration starts a new run. */
export const cachedAcrossRequestsBy = <Key, A, E, R, Services>(
  input: Effect.Effect<Key, E, R>,
  build: (key: Key) => Effect.Effect<A, E, R>,
  equal: (left: Key, right: Key) => boolean,
  options: SharedRunOptions<Services>
): Effect.Effect<Effect.Effect<A, E, R | Services>> =>
  Effect.sync(() => {
    const share = makeSharedRuns<Key, A, E, R, Services>(options, equal, {
      ttlMs: Number.POSITIVE_INFINITY,
      now: Date.now,
    });
    return input.pipe(Effect.flatMap((key) => share(key, build(key))));
  });
