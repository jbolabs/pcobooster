/**
 * Asks the live site for its health the way a signed-out client would, through the product Worker
 * to the API, and alerts when it fails twice in a row. The API reports its own failures; this
 * notices when it cannot, because it never started, hangs, or is not reached. The answer needs
 * the API's whole startup but no sign-in and no Planning Center request.
 */
import { moduleLog } from "@pcobooster/api/logging";
import type { ReportRequestError } from "@pcobooster/api/modules/analytics/posthog-exception";
import {
  CLIENT_HEADER,
  formatClientHeader,
} from "@pcobooster/contracts/http/client-version";
import { healthOutputSchema } from "@pcobooster/contracts/http/health";
import { REQUEST_ID_HEADER } from "@pcobooster/contracts/http/request-diagnostics";
import { API_PREFIX } from "@pcobooster/contracts/http/route";
import { Duration, Effect, Option, Schema } from "effect";

/** An outage alerts within about six minutes, then again each run until the site answers. */
export const SITE_WATCH_CRON = "*/5 * * * *";

const HEALTH_PATH = `${API_PREFIX}/health`;
/** Longer than a cold start takes; a request still waiting then is as good as failed. */
const ANSWER_TIMEOUT_MS = 15_000;
/** Outlasts a deploy's rollout and a single dropped connection. */
const RETRY_AFTER = Duration.seconds(30);

const log = moduleLog("site-watch");
const decodeHealth = Schema.decodeUnknownOption(
  Schema.fromJsonString(healthOutputSchema)
);

export interface SiteWatch {
  readonly origin: string;
  readonly fetch: typeof globalThis.fetch;
  /** Null where the stage has no error tracking. */
  readonly report: ReportRequestError | null;
}

/** What went wrong with one request, or null when the site answered as it should. */
const problemWith = async (
  { origin, fetch: send }: SiteWatch,
  requestId: string
): Promise<string | null> => {
  try {
    const response = await send(`${origin}${HEALTH_PATH}`, {
      headers: {
        [CLIENT_HEADER]: formatClientHeader("deploy"),
        [REQUEST_ID_HEADER]: requestId,
      },
      signal: AbortSignal.timeout(ANSWER_TIMEOUT_MS),
    });
    if (!response.ok) {
      return `answered ${response.status}`;
    }
    return Option.isSome(decodeHealth(await response.text()))
      ? null
      : "answered something other than its health";
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
};

/** One scheduled check. Never fails. */
export const watchSite = (watch: SiteWatch): Effect.Effect<void> =>
  Effect.gen(function* checkSite() {
    const check = Effect.promise(async () => {
      const requestId = crypto.randomUUID();
      return { requestId, problem: await problemWith(watch, requestId) };
    });
    const first = yield* check;
    if (first.problem === null) {
      yield* log.info("Site is up", first);
      return;
    }
    yield* log.warn("Site check failed; trying again", first);
    yield* Effect.sleep(RETRY_AFTER);
    const second = yield* check;
    if (second.problem === null) {
      yield* log.info("Site is up", second);
      return;
    }
    yield* log.error("Site is down", second);
    const { report } = watch;
    if (report !== null) {
      yield* Effect.tryPromise(async () => {
        await report({
          error: new Error(
            `pcobooster.com failed two checks in a row: ${second.problem}`
          ),
          code: "SITE_DOWN",
          path: "cron:site-watch",
          method: "SCHEDULED",
          requestId: second.requestId,
          procedure: "siteWatch",
        });
      }).pipe(
        Effect.catchCause(() => log.error("Failed to report the site down"))
      );
    }
  });
