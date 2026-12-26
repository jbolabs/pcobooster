import { setImmediate as nextTurn } from "node:timers/promises";

import type { ReportedRequestError } from "@pcobooster/api/modules/analytics/posthog-exception";
import { recordLogs } from "@pcobooster/api/testing/logs";
import { Effect, Fiber } from "effect";
import * as TestClock from "effect/testing/TestClock";
import { describe, expect, it } from "vitest";

import { watchSite } from "./site-watch";

const healthy = () => Response.json({ status: "ok", version: "abc123" });
const failing = () => new Response(null, { status: 500 });

/** Runs one check of a site that gives these answers in turn, letting the wait pass at once. */
const watch = async (answers: readonly (() => Response)[]) => {
  const requests: Request[] = [];
  const reports: ReportedRequestError[] = [];
  const { lines, capture } = recordLogs();
  await Effect.runPromise(
    Effect.gen(function* runCheck() {
      const check = yield* Effect.forkChild(
        capture(
          watchSite({
            origin: "https://site.test",
            fetch: async (input, init) => {
              const answer = answers[requests.length] ?? failing;
              requests.push(new Request(input, init));
              return await Promise.resolve(answer());
            },
            report: async (reported) => {
              reports.push(reported);
              await Promise.resolve();
            },
          })
        )
      );
      // Lets the first request settle, so that a failed check is waiting to try again.
      yield* Effect.promise(async () => {
        await nextTurn();
      });
      yield* TestClock.adjust("30 seconds");
      yield* Fiber.join(check);
    }).pipe(Effect.provide(TestClock.layer()))
  );
  return { requests, reports, lines };
};

describe("the site watch", () => {
  it("asks once and stays quiet while the site is up", async () => {
    const { requests, reports, lines } = await watch([healthy]);

    expect(
      requests.map(({ url, headers }) => [
        url,
        headers.get("x-pcobooster-client"),
      ])
    ).toStrictEqual([["https://site.test/api/v1/health", "deploy;api=2"]]);
    expect(lines.map(({ message }) => message)).toStrictEqual(["Site is up"]);
    expect(reports).toStrictEqual([]);
  });

  it("stays quiet when a second try succeeds", async () => {
    const { requests, reports } = await watch([failing, healthy]);

    expect(requests).toHaveLength(2);
    expect(reports).toStrictEqual([]);
  });

  it("alerts once after two failures, with the failed request’s ID", async () => {
    const { requests, reports } = await watch([
      failing,
      () => new Response("<html>Just a moment</html>"),
    ]);

    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({
      code: "SITE_DOWN",
      error: {
        message:
          "pcobooster.com failed two checks in a row: answered something other than its health",
      },
      requestId: requests[1]?.headers.get("x-request-id"),
    });
  });
});
