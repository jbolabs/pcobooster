/**
 * The production API Worker's Cron Trigger that opens a public GitHub issue for each new piece of
 * beta feedback, from the app's own form and from TestFlight, and posts TestFlight's to Slack
 * (`packages/api/src/modules/feedback/open-feedback-issues.ts`).
 */
import type { D1Database } from "@cloudflare/workers-types";
import { createDatabase } from "@pcobooster/api/db/client";
import { moduleLog } from "@pcobooster/api/logging";
import { createPostHogExceptionReporter } from "@pcobooster/api/modules/analytics/posthog-exception";
import { openFeedbackIssues } from "@pcobooster/api/modules/feedback/open-feedback-issues";
import type { FeedbackIssueProblem } from "@pcobooster/api/modules/feedback/open-feedback-issues";
import { recentTestFlightFeedback } from "@pcobooster/api/modules/feedback/testflight-feedback";
import { Effect } from "effect";

export const FEEDBACK_ISSUES_CRON = "*/15 * * * *";

/** 9 or 10 AM Pacific. A problem that heals within a day needs nobody. */
const DAILY_REPORT_HOUR_UTC = 17;

const log = moduleLog("feedback-issues");

export interface FeedbackIssueSecrets {
  readonly githubToken: string;
  readonly ascKeyId: string;
  readonly ascIssuerId: string;
  readonly ascPrivateKeyBase64: string;
}

export interface ScheduledFeedbackIssues {
  readonly database: D1Database;
  /** Null when a stored secret could not be read. */
  readonly secrets: FeedbackIssueSecrets | null;
  readonly postHogProjectKey: string;
  readonly fetch: typeof globalThis.fetch;
  readonly now: Date;
}

type ScheduledProblem =
  | FeedbackIssueProblem
  | "FEEDBACK_ISSUES_NOT_CONFIGURED"
  | "FEEDBACK_ISSUES_RUN_FAILED";

export interface ScheduledFeedbackIssuesResult {
  readonly opened: number;
  readonly problems: readonly ScheduledProblem[];
}

const failedWith = (
  problem: ScheduledProblem
): ScheduledFeedbackIssuesResult => ({ opened: 0, problems: [problem] });

const runOnce = async ({
  database,
  secrets,
  postHogProjectKey,
  fetch,
  now,
}: ScheduledFeedbackIssues): Promise<ScheduledFeedbackIssuesResult> => {
  if (
    secrets === null ||
    Object.values(secrets).some((value) => value === "")
  ) {
    return failedWith("FEEDBACK_ISSUES_NOT_CONFIGURED");
  }
  return await openFeedbackIssues({
    database: createDatabase(database),
    githubToken: secrets.githubToken,
    readTestFlight: async () =>
      await recentTestFlightFeedback({
        key: {
          keyId: secrets.ascKeyId,
          issuerId: secrets.ascIssuerId,
          privateKeyBase64: secrets.ascPrivateKeyBase64,
        },
        fetch,
        now,
      }),
    postHogProjectKey,
    fetch,
    now,
  });
};

/** These are never retried, so they are reported at once; the rest retry every run. */
const isFinal = (problem: ScheduledProblem): boolean =>
  problem === "FEEDBACK_ISSUE_UNCONFIRMED" ||
  problem === "FEEDBACK_SLACK_FAILED";

export const runScheduledFeedbackIssues = (
  options: ScheduledFeedbackIssues
): Effect.Effect<ScheduledFeedbackIssuesResult> =>
  Effect.gen(function* scheduledRun() {
    const { now } = options;
    const result = yield* Effect.tryPromise(
      async () => await runOnce(options)
    ).pipe(
      // The cause stays out of logs: a decode failure can echo what a tester wrote.
      Effect.catchCause(() =>
        Effect.succeed(failedWith("FEEDBACK_ISSUES_RUN_FAILED"))
      )
    );
    const fields = {
      opened: result.opened,
      problems: result.problems.join(","),
    };
    yield* result.problems.length === 0
      ? log.info("Feedback issues run", fields)
      : log.error("Feedback issues run needs attention", fields);
    const dailyReport =
      now.getUTCHours() === DAILY_REPORT_HOUR_UTC && now.getUTCMinutes() === 0;
    const report = createPostHogExceptionReporter({
      apiKey: options.postHogProjectKey,
      fetch: options.fetch,
      now: () => now,
    });
    if (report !== null) {
      for (const code of result.problems) {
        if (dailyReport || isFinal(code)) {
          yield* Effect.tryPromise(async () => {
            await report({
              error: new Error(`Feedback issues: ${code}`),
              code,
              path: "cron:feedback-issues",
              method: "SCHEDULED",
              requestId: `feedback-issues-${now.getTime()}`,
              procedure: "feedbackIssues",
            });
          }).pipe(
            Effect.catchCause(() =>
              log.error("Failed to report feedback issues problem", { code })
            )
          );
        }
      }
    }
    return result;
  });
