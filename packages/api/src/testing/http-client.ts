import { planningCenterRefusal } from "@pcobooster/api/testing/planning-center-addresses";
import { Effect, Option } from "effect";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";

const PLANNING_CENTER_ORIGIN = "https://api.planningcenteronline.com";

/** What a successful Planning Center DELETE answers. */
export const noContentResponse = (): HttpClientResponse.HttpClientResponse =>
  HttpClientResponse.fromWeb(
    HttpClientRequest.get(PLANNING_CENTER_ORIGIN),
    new Response(null, { status: 204 })
  );

const fetchHttpClient: HttpClient.HttpClient = Effect.runSync(
  Effect.provide(
    Effect.gen(function* readFetchHttpClient() {
      return yield* HttpClient.HttpClient;
    }),
    FetchHttpClient.layer
  )
);

/**
 * Sends every request through `fetch`, whatever its address: for tests of the client itself.
 * Tests of what the API asks Planning Center use `httpClientFor`.
 */
export const anyAddressHttpClientFor = (
  fetch: typeof globalThis.fetch
): HttpClient.HttpClient =>
  HttpClient.transform(fetchHttpClient, (effect) =>
    Effect.provideService(effect, FetchHttpClient.Fetch, fetch)
  );

/**
 * Sends every request through `fetch`, so a test can script and observe each one. A request the
 * real Planning Center would not answer dies, which no code under test can recover from.
 */
export const httpClientFor = (
  fetch: typeof globalThis.fetch
): HttpClient.HttpClient =>
  HttpClient.transform(anyAddressHttpClientFor(fetch), (effect, request) => {
    const url = Option.getOrNull(HttpClientRequest.toUrl(request));
    const refusal =
      url?.origin === PLANNING_CENTER_ORIGIN
        ? planningCenterRefusal(request.method, url)
        : null;
    return refusal === null ? effect : Effect.die(new Error(refusal));
  });

/** For tests that stub client methods: any request that reaches `fetch` fails loudly. */
export const unreachableHttpClient: HttpClient.HttpClient = httpClientFor(
  async () => {
    await Promise.resolve();
    throw new Error("Unexpected Planning Center request in a test");
  }
);
