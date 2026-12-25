import type { FeedbackSubmission } from "@pcobooster/api/modules/feedback/submit-feedback";

const APP_STORE_CONNECT_URL =
  "https://appstoreconnect.apple.com/apps/6818445756/testflight";
const TITLE_MAX_LENGTH = 80;
const LINE_BREAK = /\r?\n/u;
const EMAIL = /[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]+/gu;
const PHONE_NUMBER =
  /(?<!\d)(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}(?!\d)/gu;
const ID_SEGMENT = /\/(?=[^/]*\d)[^/]+/gu;
const QUERY = /[?#].*$/u;

/** One piece of feedback as an issue on the public repository. */
export interface FeedbackIssue {
  readonly title: string;
  readonly body: string;
  readonly labels: readonly string[];
}

export interface AppFeedback extends Pick<
  FeedbackSubmission,
  "message" | "path" | "userAgent"
> {
  readonly id: number;
  readonly createdAt: Date;
}

export interface TestFlightFeedback {
  readonly id: string;
  readonly kind: "screenshot" | "crash";
  readonly createdAt: Date;
  readonly comment: string | null;
  readonly deviceModel: string | null;
  readonly osVersion: string | null;
  readonly build: string | null;
}

/** Keeps outside text from tagging people or adding HTML. */
const plain = (text: string): string =>
  text.replaceAll("<", "&lt;").replaceAll("@", "@\u200B");

/** What a person wrote, without contact details. */
const publicText = (text: string): string =>
  plain(text.replaceAll(EMAIL, "[email]").replaceAll(PHONE_NUMBER, "[phone]"));

const quote = (text: string): string =>
  publicText(text)
    .split(LINE_BREAK)
    .map((line) => `> ${line}`)
    .join("\n");

const titleFrom = (text: string): string => {
  const [firstLine = ""] = publicText(text.trim()).split(LINE_BREAK);
  return firstLine.length > TITLE_MAX_LENGTH
    ? `${firstLine.slice(0, TITLE_MAX_LENGTH - 1).trimEnd()}…`
    : firstLine;
};

const details = (rows: readonly (readonly [string, string | null])[]): string =>
  rows
    .flatMap(([label, value]) =>
      value === null ? [] : [`- **${label}:** ${plain(value)}`]
    )
    .join("\n");

/**
 * Names nobody. The feedback number finds its author in the database, and the Slack message
 * carries the same report with their name and session replay.
 */
export const appFeedbackIssue = (feedback: AppFeedback): FeedbackIssue => ({
  title: titleFrom(feedback.message),
  labels: ["beta feedback"],
  body: [
    quote(feedback.message),
    details([
      ["Page", feedback.path.replace(QUERY, "").replaceAll(ID_SEGMENT, "/:id")],
      ["Browser or app", feedback.userAgent],
      ["Feedback", String(feedback.id)],
    ]),
  ].join("\n\n"),
});

/** Screenshots, crash logs, and the tester's email address stay in App Store Connect. */
export const testFlightIssue = (
  feedback: TestFlightFeedback
): FeedbackIssue => {
  const comment = feedback.comment?.trim() ?? "";
  const kind = feedback.kind === "crash" ? "Crash" : "Screenshot";
  return {
    title:
      comment === ""
        ? `${kind} from ${feedback.deviceModel ?? "TestFlight"}`
        : titleFrom(comment),
    labels:
      feedback.kind === "crash" ? ["beta feedback", "bug"] : ["beta feedback"],
    body: [
      ...(comment === "" ? [] : [quote(comment)]),
      details([
        ["Build", feedback.build],
        ["Device", feedback.deviceModel],
        ["iOS", feedback.osVersion],
        ["TestFlight feedback", feedback.id],
      ]),
      `[${kind} in App Store Connect](${APP_STORE_CONNECT_URL})`,
    ].join("\n\n"),
  };
};
