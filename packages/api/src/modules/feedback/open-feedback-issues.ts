import type { Db } from "@pcobooster/api/db/client";
import { feedback, feedbackIssues } from "@pcobooster/api/db/schema";
import { createPostHogCaptureSender } from "@pcobooster/api/modules/analytics/posthog-capture";
import {
  appFeedbackIssue,
  testFlightIssue,
} from "@pcobooster/api/modules/feedback/feedback-report";
import type {
  FeedbackIssue,
  TestFlightFeedback,
} from "@pcobooster/api/modules/feedback/feedback-report";
import { asc, eq, gte } from "drizzle-orm";
import { Schema } from "effect";

const ISSUES_URL = "https://api.github.com/repos/jbolabs/pcobooster/issues";
const REQUEST_TIMEOUT_MS = 15_000;
const HTTP_CLIENT_ERROR = 400;
const HTTP_SERVER_ERROR = 500;
/** Feedback sent before people were told it is posted publicly stays private. */
const PUBLISH_FROM = new Date("2026-12-25T00:00:00.000Z");
const RETRY_FOR_MS = 14 * 24 * 60 * 60 * 1000;
/** Each costs up to five subrequests, well inside the API Worker's 80. */
export const ISSUES_PER_RUN = 10;

const decodeCreatedIssue = Schema.decodeUnknownSync(
  Schema.Struct({ html_url: Schema.String })
);

export type FeedbackIssueProblem =
  | "FEEDBACK_TESTFLIGHT_UNREADABLE"
  | "FEEDBACK_ISSUE_REFUSED"
  | "FEEDBACK_ISSUE_UNCONFIRMED"
  | "FEEDBACK_SLACK_FAILED";

export interface FeedbackIssueRun {
  readonly opened: number;
  readonly problems: readonly FeedbackIssueProblem[];
}

export interface FeedbackIssueDependencies {
  readonly database: Db;
  readonly githubToken: string;
  readonly readTestFlight: () => Promise<readonly TestFlightFeedback[]>;
  readonly postHogProjectKey: string;
  readonly fetch: typeof globalThis.fetch;
  readonly now: Date;
}

interface PendingIssue {
  readonly key: string;
  readonly createdAt: Date;
  readonly issue: FeedbackIssue;
  /** Null for in-app feedback, which reached Slack when it was sent. */
  readonly testFlight: TestFlightFeedback | null;
}

/** GitHub said no, so nothing was published and a later run can try again. */
class IssueRefusedError extends Error {
  override readonly name = "IssueRefusedError";
}

const openIssue = async (
  { fetch: send, githubToken }: FeedbackIssueDependencies,
  issue: FeedbackIssue
): Promise<string> => {
  const response = await send(ISSUES_URL, {
    method: "POST",
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${githubToken}`,
      "content-type": "application/json",
      "user-agent": "pcobooster-feedback",
      "x-github-api-version": "2022-11-28",
    },
    body: JSON.stringify(issue),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (
    response.status >= HTTP_CLIENT_ERROR &&
    response.status < HTTP_SERVER_ERROR
  ) {
    throw new IssueRefusedError(`GitHub answered ${response.status}`);
  }
  if (!response.ok) {
    throw new Error(`GitHub answered ${response.status}`);
  }
  return decodeCreatedIssue(await response.json()).html_url;
};

/** A PostHog destination posts this event to `#pcobooster-alerts`; see docs/analytics.md. */
const announceTestFlight = async (
  dependencies: FeedbackIssueDependencies,
  report: TestFlightFeedback,
  issueUrl: string
): Promise<void> => {
  await createPostHogCaptureSender(dependencies.fetch)({
    api_key: dependencies.postHogProjectKey,
    event: "testflight feedback received",
    distinct_id: "pcobooster-testflight",
    timestamp: dependencies.now.toISOString(),
    properties: {
      $process_person_profile: false,
      source: "server",
      kind: report.kind,
      message: report.comment ?? "No comment",
      device: report.deviceModel ?? "Unknown device",
      os_version: report.osVersion ?? "unknown",
      build: report.build ?? "unknown",
      issue_url: issueUrl,
    },
  });
};

const publish = async (
  dependencies: FeedbackIssueDependencies,
  { key, issue, testFlight }: PendingIssue
): Promise<FeedbackIssueProblem | null> => {
  const { database, now } = dependencies;
  const [claimed] = await database
    .insert(feedbackIssues)
    .values({ feedbackKey: key, createdAt: now })
    .onConflictDoNothing()
    .returning({ key: feedbackIssues.feedbackKey });
  if (claimed === undefined) {
    return null;
  }
  let issueUrl: string;
  try {
    issueUrl = await openIssue(dependencies, issue);
  } catch (error) {
    if (!(error instanceof IssueRefusedError)) {
      return "FEEDBACK_ISSUE_UNCONFIRMED";
    }
    await database
      .delete(feedbackIssues)
      .where(eq(feedbackIssues.feedbackKey, key));
    return "FEEDBACK_ISSUE_REFUSED";
  }
  await database
    .update(feedbackIssues)
    .set({ issueUrl })
    .where(eq(feedbackIssues.feedbackKey, key));
  if (testFlight !== null) {
    try {
      await announceTestFlight(dependencies, testFlight, issueUrl);
    } catch {
      return "FEEDBACK_SLACK_FAILED";
    }
  }
  return null;
};

/** Opens one public issue for each piece of feedback that has none yet, oldest first. */
export const openFeedbackIssues = async (
  dependencies: FeedbackIssueDependencies
): Promise<FeedbackIssueRun> => {
  const { database, now } = dependencies;
  const since = new Date(
    Math.max(PUBLISH_FROM.getTime(), now.getTime() - RETRY_FOR_MS)
  );
  const problems = new Set<FeedbackIssueProblem>();
  const readTestFlight = async () => {
    try {
      return await dependencies.readTestFlight();
    } catch {
      problems.add("FEEDBACK_TESTFLIGHT_UNREADABLE");
      return [];
    }
  };
  const [fromApp, fromTestFlight, existing] = await Promise.all([
    database
      .select()
      .from(feedback)
      .where(gte(feedback.createdAt, since))
      .orderBy(asc(feedback.createdAt)),
    readTestFlight(),
    database
      .select({ key: feedbackIssues.feedbackKey })
      .from(feedbackIssues)
      .where(gte(feedbackIssues.createdAt, since)),
  ]);
  const existingKeys = new Set(existing.map(({ key }) => key));
  const pending: PendingIssue[] = [
    ...fromApp.map((row) => ({
      key: `app:${row.id}`,
      createdAt: row.createdAt,
      issue: appFeedbackIssue(row),
      testFlight: null,
    })),
    ...fromTestFlight.map((report) => ({
      key: `testflight-${report.kind}:${report.id}`,
      createdAt: report.createdAt,
      issue: testFlightIssue(report),
      testFlight: report,
    })),
  ]
    .filter(
      ({ key, createdAt }) => createdAt >= since && !existingKeys.has(key)
    )
    .toSorted((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .slice(0, ISSUES_PER_RUN);
  let opened = 0;
  for (const item of pending) {
    // GitHub asks clients to create content one request at a time.
    // oxlint-disable-next-line no-await-in-loop
    const problem = await publish(dependencies, item);
    if (problem !== null) {
      problems.add(problem);
    }
    if (
      problem === "FEEDBACK_ISSUE_REFUSED" ||
      problem === "FEEDBACK_ISSUE_UNCONFIRMED"
    ) {
      // The next item would most likely fail the same way.
      break;
    }
    opened += 1;
  }
  return { opened, problems: [...problems] };
};
