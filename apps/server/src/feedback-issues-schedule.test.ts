/**
 * The production cron's run over a real (local) D1 binding, with GitHub, App Store Connect, and
 * PostHog faked at their HTTP boundary.
 */
import { generateKeyPairSync, verify } from "node:crypto";

import { createDatabase } from "@pcobooster/api/db/client";
import { feedback, feedbackIssues } from "@pcobooster/api/db/schema";
import { Effect, Schema } from "effect";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { createLocalD1 } from "../../../scripts/database/local-d1";
import { runScheduledFeedbackIssues } from "./feedback-issues-schedule";
import type { FeedbackIssueSecrets } from "./feedback-issues-schedule";

const { runtime, binding } = await createLocalD1("feedback-issues-cron");
const database = createDatabase(binding);

const { privateKey, publicKey } = generateKeyPairSync("ec", {
  namedCurve: "P-256",
});
const secrets: FeedbackIssueSecrets = {
  githubToken: "github-token",
  ascKeyId: "KEY123",
  ascIssuerId: "issuer",
  ascPrivateKeyBase64: Buffer.from(
    privateKey.export({ type: "pkcs8", format: "pem" })
  ).toString("base64"),
};

const decodeIssue = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Struct({ title: Schema.String }))
);
const decodeCapture = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      event: Schema.String,
      properties: Schema.Record(Schema.String, Schema.Json),
    })
  )
);

const screenshotReport = {
  data: [
    {
      type: "betaFeedbackScreenshotSubmissions",
      id: "AD8J",
      attributes: {
        createdDate: "2026-12-26T17:30:00.000Z",
        comment: "Songs overlap",
        deviceModel: "iPhone18,1",
        osVersion: "26.2",
      },
      relationships: { build: { data: { type: "builds", id: "build-1" } } },
    },
  ],
  included: [{ type: "builds", id: "build-1", attributes: { version: "386" } }],
};

/** Whether Apple would accept the token: signed by the key, for this API, and still current. */
const isValidAppleToken = (authorization: string | null, now: Date) => {
  const [header = "", claims = "", signature = ""] = (authorization ?? "")
    .replace("Bearer ", "")
    .split(".");
  const { aud, iss, exp } = Schema.decodeUnknownSync(
    Schema.fromJsonString(
      Schema.Struct({ aud: Schema.String, iss: Schema.String, exp: Schema.Int })
    )
  )(Buffer.from(claims, "base64url").toString());
  const secondsLeft = exp - now.getTime() / 1000;
  return (
    aud === "appstoreconnect-v1" &&
    iss === "issuer" &&
    secondsLeft > 0 &&
    secondsLeft <= 1200 &&
    verify(
      "sha256",
      Buffer.from(`${header}.${claims}`),
      { key: publicKey, dsaEncoding: "ieee-p1363" },
      Buffer.from(signature, "base64url")
    )
  );
};

const services = ({
  github = 201,
  apple = 200,
  now = "2026-12-26T18:15:00.000Z",
}: { github?: number | "timeout"; apple?: number; now?: string } = {}) => {
  const issues: string[] = [];
  const captures: ReturnType<typeof decodeCapture>[] = [];
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.host === "api.github.com") {
      if (
        url.pathname !== "/repos/jbolabs/pcobooster/issues" ||
        request.headers.get("authorization") !== "Bearer github-token"
      ) {
        return new Response("{}", { status: 404 });
      }
      issues.push(decodeIssue(await request.text()).title);
      if (github === "timeout") {
        throw new DOMException("Timed out", "TimeoutError");
      }
      return Response.json(
        { html_url: `https://github.com/issues/${issues.length}` },
        { status: github }
      );
    }
    if (url.host === "api.appstoreconnect.apple.com") {
      if (
        !isValidAppleToken(request.headers.get("authorization"), new Date(now))
      ) {
        return new Response("{}", { status: 401 });
      }
      return Response.json(
        url.pathname.endsWith("ScreenshotSubmissions")
          ? screenshotReport
          : { data: [] },
        { status: apple }
      );
    }
    captures.push(decodeCapture(await request.text()));
    return new Response("{}");
  };
  const run = async (overrides: { secrets?: null } = {}) =>
    await Effect.runPromise(
      runScheduledFeedbackIssues({
        database: binding,
        secrets,
        postHogProjectKey: "phc_project",
        fetch,
        now: new Date(now),
        ...overrides,
      })
    );
  return { run, issues, captures };
};

const sendFromApp = async (message: string, createdAt: string) => {
  await database.insert(feedback).values({
    userId: "user-1",
    message,
    path: "/services",
    createdAt: new Date(createdAt),
  });
};

describe(runScheduledFeedbackIssues, () => {
  beforeEach(async () => {
    await database.delete(feedbackIssues);
    await database.delete(feedback);
  });

  afterAll(async () => {
    await runtime.dispose();
  });

  it("opens one issue per report, oldest first, and tells Slack about TestFlight's", async () => {
    await sendFromApp("Sent before the notice", "2026-12-24T12:00:00.000Z");
    await sendFromApp("Drag is stuck", "2026-12-26T17:00:00.000Z");
    const { run, issues, captures } = services();

    const first = await run();
    const second = await run();

    expect({ first, second, issues, captures }).toStrictEqual({
      first: { opened: 2, problems: [] },
      second: { opened: 0, problems: [] },
      issues: ["Drag is stuck", "Songs overlap"],
      captures: [
        {
          event: "testflight feedback received",
          properties: {
            $process_person_profile: false,
            source: "server",
            kind: "screenshot",
            message: "Songs overlap",
            device: "iPhone18,1",
            os_version: "26.2",
            build: "386",
            issue_url: "https://github.com/issues/2",
          },
        },
      ],
    });
  });

  it("tries again after GitHub refuses", async () => {
    await sendFromApp("Drag is stuck", "2026-12-26T17:00:00.000Z");

    const refused = await services({ github: 401 }).run();
    const recovered = services();
    await recovered.run();

    expect({ refused, issues: recovered.issues }).toStrictEqual({
      refused: { opened: 0, problems: ["FEEDBACK_ISSUE_REFUSED"] },
      issues: ["Drag is stuck", "Songs overlap"],
    });
  });

  it("never posts a report twice when GitHub's answer is lost", async () => {
    await sendFromApp("Drag is stuck", "2026-12-26T17:00:00.000Z");
    const lost = services({ github: "timeout" });

    const result = await lost.run();
    const later = services();
    await later.run();

    expect({
      result,
      reported: lost.captures.map(({ properties }) => properties.error_code),
      laterIssues: later.issues,
    }).toStrictEqual({
      result: { opened: 0, problems: ["FEEDBACK_ISSUE_UNCONFIRMED"] },
      reported: ["FEEDBACK_ISSUE_UNCONFIRMED"],
      laterIssues: ["Songs overlap"],
    });
  });

  it("still posts the app's feedback when Apple is down, and alerts once a day", async () => {
    await sendFromApp("Drag is stuck", "2026-12-26T16:00:00.000Z");
    const quiet = services({ apple: 500 });
    const daily = services({ apple: 500, now: "2026-12-26T17:00:00.000Z" });

    const result = await quiet.run();
    await daily.run();

    expect({
      result,
      issues: quiet.issues,
      quietReports: quiet.captures.length,
      dailyReports: daily.captures.map(
        ({ properties }) => properties.error_code
      ),
    }).toStrictEqual({
      result: { opened: 1, problems: ["FEEDBACK_TESTFLIGHT_UNREADABLE"] },
      issues: ["Drag is stuck"],
      quietReports: 0,
      dailyReports: ["FEEDBACK_TESTFLIGHT_UNREADABLE"],
    });
  });

  it("posts nothing without its secrets", async () => {
    await sendFromApp("Drag is stuck", "2026-12-26T17:00:00.000Z");
    const { run, issues } = services();

    expect({ result: await run({ secrets: null }), issues }).toStrictEqual({
      result: { opened: 0, problems: ["FEEDBACK_ISSUES_NOT_CONFIGURED"] },
      issues: [],
    });
  });
});
