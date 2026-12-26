/**
 * The last stop for a failed request. A procedure reports its own failure (`ProcedureScope`), so
 * anything that fails before one starts, such as the isolate's shared startup, or outside the
 * product API, such as sign-in, would otherwise answer 500 with nobody told. This wraps the
 * whole request: an answer of 500 or above that no procedure reported writes one `rpc` line and
 * is reported once, with the request ID.
 */
import { createRequestContext } from "@pcobooster/api/application/context";
import {
  causeError,
  PROCEDURE_LOG_MESSAGE,
  procedureLogFields,
  unexpectedOutcome,
} from "@pcobooster/api/http/outcome";
import type { ReportProcedureFailure } from "@pcobooster/api/http/outcome";
import { moduleLog } from "@pcobooster/api/logging";
import { InternalError } from "@pcobooster/contracts/faults/internal-error";
import { procedureRoutes } from "@pcobooster/contracts/http/api";
import { CLIENT_HEADER } from "@pcobooster/contracts/http/client-version";
import {
  APP_RELEASE_HEADER,
  parseAppRelease,
} from "@pcobooster/contracts/http/request-diagnostics";
import { API_PREFIX, matchRoute } from "@pcobooster/contracts/http/route";
import {
  parseRequestPriority,
  REQUEST_PRIORITY_HEADER,
} from "@pcobooster/contracts/request-priority";
import { Cause, Effect, Schema } from "effect";
import * as HttpServerError from "effect/http/HttpServerError";
import * as HttpServerRequest from "effect/http/HttpServerRequest";
import * as HttpServerResponse from "effect/http/HttpServerResponse";

const FIRST_FAILURE_STATUS = 500;
/** `/api/auth/get-session`, `/api/updates/assets`: enough to group by, short of any token or hash. */
const NAMED_SEGMENTS = 3;

const log = moduleLog("rpc");
const encodeInternalError = Schema.encodeSync(InternalError);

/** The matched template, so that alerts group and never carry an id from the path. */
const routeOf = (method: string, pathname: string) => {
  const match = matchRoute(procedureRoutes, method, pathname);
  if (match.kind === "found") {
    return { procedure: match.route.tag, route: match.route.path };
  }
  if (pathname.startsWith(`${API_PREFIX}/`)) {
    return { procedure: null, route: `${API_PREFIX}/*` };
  }
  const named = pathname.split("/").slice(1, NAMED_SEGMENTS + 1);
  return { procedure: null, route: `/${named.join("/")}` };
};

/** Whether the framework answers this failure itself, below 500: an unknown path, or a caller who left. */
const isExpected = (cause: Cause.Cause<unknown>) =>
  Cause.hasInterruptsOnly(cause)
    ? Effect.succeed(true)
    : Effect.map(
        HttpServerError.causeResponse(cause),
        ([response]) => response.status < FIRST_FAILURE_STATUS
      );

/**
 * Runs `serve` with a reporter that remembers whether this request's failure was already sent,
 * and reports what got past it. A failure is answered as `InternalError`, which every client
 * decodes, in place of the framework's empty 500.
 */
export const reportEscapedFailures = <Failure, Services>(
  report: ReportProcedureFailure | null,
  serve: (
    report: ReportProcedureFailure | null
  ) => Effect.Effect<HttpServerResponse.HttpServerResponse, Failure, Services>,
  now: () => number = Date.now
) =>
  Effect.gen(function* lastStop() {
    const httpRequest = yield* HttpServerRequest.HttpServerRequest;
    const startedAt = now();
    let procedureFailed = false;
    const reportOnce: ReportProcedureFailure = (failure) => {
      procedureFailed ||= failure.fields.status >= FIRST_FAILURE_STATUS;
      return report === null ? Effect.void : report(failure);
    };

    const tell = (status: number, cause: Cause.Cause<unknown>) =>
      Effect.gen(function* tellOfFailure() {
        const request = yield* HttpServerRequest.toWeb(httpRequest).pipe(
          Effect.orDie
        );
        const { requestId, headers, method, url } =
          createRequestContext(request);
        const fields = {
          ...procedureLogFields(
            {
              ...routeOf(method, new URL(url).pathname),
              requestId,
              method,
              client: headers.get(CLIENT_HEADER),
              appRelease: parseAppRelease(headers.get(APP_RELEASE_HEADER)),
              priority: parseRequestPriority(
                headers.get(REQUEST_PRIORITY_HEADER)
              ),
              kind: null,
              startedAt,
              accounting: null,
            },
            unexpectedOutcome(cause),
            now()
          ),
          status,
        };
        const error = causeError(cause);
        yield* log.error(PROCEDURE_LOG_MESSAGE, fields, error);
        if (report !== null) {
          yield* report({ fields, error });
        }
      });

    return yield* serve(reportOnce).pipe(
      Effect.tap((response) =>
        response.status >= FIRST_FAILURE_STATUS && !procedureFailed
          ? tell(
              response.status,
              Cause.die(
                new Error(`Answered ${response.status} outside a procedure`)
              )
            )
          : Effect.void
      ),
      Effect.catchCause((cause) =>
        Effect.gen(function* answerFailure() {
          if (yield* isExpected(cause)) {
            return yield* Effect.failCause(cause);
          }
          yield* tell(FIRST_FAILURE_STATUS, cause);
          return HttpServerResponse.jsonUnsafe(
            encodeInternalError(new InternalError({})),
            {
              status: FIRST_FAILURE_STATUS,
              headers: { "cache-control": "private, no-store" },
            }
          );
        })
      )
    );
  });
