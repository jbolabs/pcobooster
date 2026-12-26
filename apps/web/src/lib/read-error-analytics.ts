import type { captureAnalyticsException } from "@pcobooster/analytics/client";
import { failureCode } from "@pcobooster/client/product-client";
import { RateLimited } from "@pcobooster/contracts/faults/rate-limited";
import { QueryCache } from "@tanstack/react-query";
import type { Query } from "@tanstack/react-query";
import { Option, Schema } from "effect";

const decodeReadOperation = Schema.decodeUnknownOption(
  Schema.Literals([
    "planning-center-accounts",
    "planning-center-access",
    "features",
    "planning-center-organization-time-zone",
    "service-types",
    "plans",
    "plan-details",
    "adjacent-plans",
    "past-plans",
    "same-time-plans",
    "plan-files",
    "plan-live",
    "plan-notes",
    "plan-templates",
    "service-type-positions",
    "usual-staffing",
    "lineup-candidates",
    "date-changes",
    "roster-blockouts",
    "team-away",
    "my-blockouts",
    "my-blockout-dates",
    "my-past-year",
    "song-histories",
    "team-positions",
    "people",
    "people-plan-window-history",
    "people-candidate-details",
    "people-past-plans",
    "past-songs",
    "people-search",
    "people-dashboard-roster",
    "people-dashboard-activity",
    "people-dashboard-person",
    "team-position-people",
    "blockouts",
    "my-scheduled-plans",
    "my-signups",
    "open-spots",
    "plan-items",
    "plan-times",
    "song-search",
    "song-library",
    "song-suggestions",
    "song-history",
    "song-options",
    "chord-chart-song",
    "lyrics-search",
    "chord-chart-pdf",
  ])
);
const decodeErrorCode = Schema.decodeUnknownOption(
  Schema.Literals([
    "UNAUTHORIZED",
    "FORBIDDEN",
    "NOT_FOUND",
    "BAD_REQUEST",
    "ALREADY_SCHEDULED",
    "POSITION_MISMATCH",
    "CONFLICT",
    "TOO_MANY_REQUESTS",
    "BAD_GATEWAY",
    "INTERNAL_SERVER_ERROR",
    "SERVICE_UNAVAILABLE",
    "NETWORK_ERROR",
    "GATEWAY_TIMEOUT",
    "CLIENT_OUTDATED",
  ])
);

/**
 * Planning Center had no room for a read nobody is waiting on. The page's own query reads it
 * again later and reports for itself if that keeps failing.
 */
const wasHeldBack = (
  error: Error,
  { meta }: Pick<Query<unknown, unknown, unknown>, "meta">
): boolean =>
  error instanceof RateLimited && meta?.requestPriority === "speculative";

/**
 * One report for every terminal read failure, after retries, including background work, except
 * speculative reads held back to keep room for what the user is waiting on. Each
 * failure also goes to `onFailure` (the session-expiry handler).
 */
export const createReadErrorCache = (
  capture: typeof captureAnalyticsException,
  onFailure?: (error: Error, request: "read") => void
): QueryCache =>
  new QueryCache({
    onError: (error, query) => {
      onFailure?.(error, "read");
      if (wasHeldBack(error, query)) {
        return;
      }
      const operationName = Option.getOrElse(
        decodeReadOperation(query.queryKey[0]),
        () => "unknown-read"
      );
      const errorCode = Option.getOrElse(
        decodeErrorCode(failureCode(error)),
        () => "UNKNOWN"
      );
      // Provider messages, query IDs, and bodies may contain private data. Report a
      // stable synthetic exception; the SDK attaches the signed-in person and session.
      const reported = new Error(
        `Failed to load ${operationName} (${errorCode})`
      );
      reported.name = "DataLoadError";
      capture(reported, {
        operation: operationName,
        error_code: errorCode,
        outcome: "read_failed",
      });
    },
  });
