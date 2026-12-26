import type { PlanningCenterAccessDependencies } from "@pcobooster/api/application/planning-center-access";
import { MobileUpdates } from "@pcobooster/api/http/mobile-updates";
import type { ReportProcedureFailure } from "@pcobooster/api/http/outcome";
import { IsolateServer } from "@pcobooster/api/http/procedure-scope";
import type { ScheduleAuditDependencies } from "@pcobooster/api/http/schedule-audit";
import type { UpdateStore } from "@pcobooster/api/modules/mobile-updates/update-store";
import { PlanningCenterRatePacer } from "@pcobooster/api/planning-center/rate-pacer";
import type { ServerDependencies } from "@pcobooster/api/server";
import { unreachableHttpClient } from "@pcobooster/api/testing/http-client";
import { recordLogs } from "@pcobooster/api/testing/logs";
import { emptyUpdateStore } from "@pcobooster/api/testing/mobile-updates";
import { makeProductClient } from "@pcobooster/client/product-client";
import type {
  ProductClient,
  ProductClientConfig,
} from "@pcobooster/client/product-client";
import { Effect, Scope } from "effect";
import type { Tracer } from "effect";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpEffect from "effect/http/HttpEffect";

import { reportEscapedFailures } from "./escaped-failures";
import { AuthWriteLimit, makeHttpApp } from "./http-app";
import type { AuthWriteLimiter } from "./http-app";

export const TEST_API_ORIGIN = "http://api.test";

export interface HttpAppTestOptions {
  readonly server: ServerDependencies;
  /** How each endpoint resolves Planning Center access; the Worker's own by default. */
  readonly access?: PlanningCenterAccessDependencies;
  readonly scheduleAudit?: ScheduleAuditDependencies;
  readonly report?: ReportProcedureFailure | null;
  readonly allowAuthWrite?: AuthWriteLimiter;
  readonly authHandler?: (request: Request) => Promise<Response> | Response;
  /** What Planning Center calls reach; any request fails the test by default. */
  readonly httpClient?: HttpClient.HttpClient;
  /** Records the spans endpoints run in. */
  readonly tracer?: Tracer.Tracer;
  /** The update bucket; empty by default. */
  readonly updates?: UpdateStore;
}

export interface HttpAppTest {
  /** Serves one HTTP request as the API Worker's router does, pre-response handlers included. */
  readonly fetch: (request: Request) => Promise<Response>;
  /** `fetch` for a path on the test origin. */
  readonly request: (path: string, init?: RequestInit) => Promise<Response>;
  /** The product API client, sending through `fetch` above. */
  readonly client: (
    config?: Partial<Omit<ProductClientConfig, "url" | "fetch">>
  ) => ProductClient;
  /** Every Effect log line the router and its endpoints wrote. */
  readonly logs: ReturnType<typeof recordLogs>["lines"];
}

/**
 * The Worker's router in Node, built once as the Worker builds it, so unit tests cover routing,
 * CORS, the cache policy, Better Auth, and the product API together. Each request brings the
 * server as the Worker's do. Work left after a disconnect runs before the response settles,
 * instead of under workerd's `waitUntil`.
 */
export const serveHttpForTest = (options: HttpAppTestOptions): HttpAppTest => {
  const { lines, capture } = recordLogs();
  const scope = Scope.makeUnsafe();
  const withAuthLimit = <Value, Failure, Requirements>(
    effect: Effect.Effect<Value, Failure, Requirements>
  ) =>
    options.allowAuthWrite === undefined
      ? effect
      : Effect.provideService(effect, AuthWriteLimit, options.allowAuthWrite);
  const handler = Effect.runPromise(
    makeHttpApp({
      publicOrigin: options.server.config.publicOrigin,
      pacer: new PlanningCenterRatePacer(),
      afterDisconnect: (work) => work,
      access: options.access,
      scheduleAudit: options.scheduleAudit,
      authHandler: options.authHandler,
    }).pipe(
      Scope.provide(scope),
      Effect.map((http) =>
        HttpEffect.toWebHandler(
          capture(
            reportEscapedFailures(options.report ?? null, (report) =>
              http.pipe(
                withAuthLimit,
                Effect.provideService(IsolateServer, {
                  server: options.server,
                  report,
                }),
                Effect.provideService(
                  MobileUpdates,
                  options.updates ?? emptyUpdateStore
                ),
                Effect.provideService(
                  HttpClient.HttpClient,
                  options.httpClient ?? unreachableHttpClient
                ),
                options.tracer === undefined
                  ? (effect) => effect
                  : Effect.withTracer(options.tracer)
              )
            )
          )
        )
      )
    )
  );
  const fetch = async (request: Request): Promise<Response> =>
    await (
      await handler
    )(request);
  return {
    fetch,
    request: async (path, init) =>
      await fetch(new Request(`${TEST_API_ORIGIN}${path}`, init)),
    client: (config = {}) =>
      makeProductClient({
        client: "web",
        credentials: "omit",
        ...config,
        url: TEST_API_ORIGIN,
        fetch: async (input, init) => await fetch(new Request(input, init)),
      }),
    logs: lines,
  };
};
