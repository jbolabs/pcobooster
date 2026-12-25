import {
  appFeedbackIssue,
  testFlightIssue,
} from "@pcobooster/api/modules/feedback/feedback-report";
import { describe, expect, it } from "vitest";

describe(appFeedbackIssue, () => {
  it("posts what happened without contact details, IDs, mentions, or HTML", () => {
    expect(
      appFeedbackIssue({
        id: 7,
        createdAt: new Date("2026-12-26T18:00:00.000Z"),
        message:
          "Times are wrong on 2026-12-27\nReach me at ada@example.com or (555) 010-4477, cc @octocat <img>",
        path: "/services/123/plans/456/times?tab=2",
        userAgent: "Safari/605.1.15",
      })
    ).toStrictEqual({
      title: "Times are wrong on 2026-12-27",
      labels: ["beta feedback"],
      body: [
        "> Times are wrong on 2026-12-27",
        "> Reach me at [email] or [phone], cc @\u200Boctocat &lt;img>",
        "",
        "- **Page:** /services/:id/plans/:id/times",
        "- **Browser or app:** Safari/605.1.15",
        "- **Feedback:** 7",
      ].join("\n"),
    });
  });

  it("shortens a long first line and leaves out an unknown browser", () => {
    const issue = appFeedbackIssue({
      id: 8,
      createdAt: new Date("2026-12-26T18:00:00.000Z"),
      message: "a".repeat(100),
      path: "/people",
      userAgent: null,
    });
    expect(issue.title).toBe(`${"a".repeat(79)}…`);
    expect(issue.body).toBe(
      `> ${"a".repeat(100)}\n\n- **Page:** /people\n- **Feedback:** 8`
    );
  });
});

describe(testFlightIssue, () => {
  it("titles a crash without a comment by its device", () => {
    expect(
      testFlightIssue({
        id: "AK7U",
        kind: "crash",
        createdAt: new Date("2026-12-26T18:00:00.000Z"),
        comment: null,
        deviceModel: "iPhone18,1",
        osVersion: "26.2",
        build: "386",
      })
    ).toStrictEqual({
      title: "Crash from iPhone18,1",
      labels: ["beta feedback", "bug"],
      body: [
        "- **Build:** 386",
        "- **Device:** iPhone18,1",
        "- **iOS:** 26.2",
        "- **TestFlight feedback:** AK7U",
        "",
        "[Crash in App Store Connect](https://appstoreconnect.apple.com/apps/6818445756/testflight)",
      ].join("\n"),
    });
  });
});
