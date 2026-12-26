import type { ReportProcedureFailure } from "@pcobooster/api/http/outcome";
import { recordLogs } from "@pcobooster/api/testing/logs";
import { testServer } from "@pcobooster/api/testing/server";
import { Effect } from "effect";
import * as HttpEffect from "effect/http/HttpEffect";
import * as HttpServerResponse from "effect/http/HttpServerResponse";
import { describe, expect, it } from "vitest";

import { reportEscapedFailures } from "./escaped-failures";
import { serveHttpForTest } from "./test-http";

const recordingReporter = () => {
  const reports: Parameters<ReportProcedureFailure>[0][] = [];
  const report: ReportProcedureFailure = (failure) =>
    Effect.sync(() => {
      reports.push(failure);
    });
  return { reports, report };
};

const get = (path: string) =>
  new Request(`http://api.test${path}`, {
    headers: {
      "x-pcobooster-client": "expo;api=2",
      "x-pcobooster-app": "1.0.0(386)+18f037e",
      "x-request-id": "request-123",
    },
  });

describe(reportEscapedFailures, () => {
  it("reports a request that fails before any procedure starts, and answers a fault clients read", async () => {
    const { reports, report } = recordingReporter();
    const { lines, capture } = recordLogs();
    const handler = HttpEffect.toWebHandler(
      capture(
        reportEscapedFailures(report, () =>
          Effect.die(new Error("private startup diagnostic"))
        )
      )
    );

    const response = await handler(
      get("/api/v1/service-types/78289/plans/89633599")
    );
    const body = await response.text();

    expect([response.status, JSON.parse(body)]).toStrictEqual([
      500,
      { _tag: "InternalError", message: "Internal server error" },
    ]);
    const fields = {
      requestId: "request-123",
      procedure: "catalog.plan",
      route: "/api/v1/service-types/:serviceTypeId/plans/:planId",
      status: 500,
      appRelease: "1.0.0(386)+18f037e",
    };
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({
      fields,
      error: { message: "private startup diagnostic" },
    });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ level: "error", message: "rpc", fields });
  });

  it("reports an answer of 500 or above given outside a procedure, without what its path carries", async () => {
    const { reports, report } = recordingReporter();
    const handler = HttpEffect.toWebHandler(
      reportEscapedFailures(report, () =>
        Effect.succeed(HttpServerResponse.text("Unavailable", { status: 503 }))
      )
    );

    const response = await handler(
      get("/api/auth/reset-password/private-token")
    );

    expect([response.status, await response.text()]).toStrictEqual([
      503,
      "Unavailable",
    ]);
    expect(
      reports.map(({ fields, error }) => [
        fields.route,
        fields.status,
        error.message,
      ])
    ).toStrictEqual([
      ["/api/auth/reset-password", 503, "Answered 503 outside a procedure"],
    ]);
  });

  it("reports sign-in failing, and leaves an unknown path as 404", async () => {
    const { reports, report } = recordingReporter();
    const route = serveHttpForTest({
      server: testServer(),
      report,
      authHandler: () => new Response(null, { status: 500 }),
    });

    const signIn = await route.fetch(get("/api/auth/get-session"));
    const unknown = await route.fetch(get("/nowhere"));

    expect([signIn.status, unknown.status]).toStrictEqual([500, 404]);
    expect(reports.map(({ fields }) => fields.route)).toStrictEqual([
      "/api/auth/get-session",
    ]);
  });
});
