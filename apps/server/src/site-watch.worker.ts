import * as Cloudflare from "@alchemy.run/cloudflare";
import { structuredLogging } from "@pcobooster/api/logging";
import { createPostHogExceptionReporter } from "@pcobooster/api/modules/analytics/posthog-exception";
import { Config, Effect } from "effect";

import { workerObservability } from "./observability";
import { SITE_WATCH_CRON, watchSite } from "./site-watch";
import { currentStageSettings } from "./stage";

/**
 * Watches production from a Worker of its own, so it keeps running when the API or the product
 * Worker does not. It has no URL; Cloudflare runs it on a schedule.
 */
export default class SiteWatch extends Cloudflare.Worker<SiteWatch>()(
  "SiteWatch",
  Effect.gen(function* siteWatchProps() {
    const { workerNames, production } = yield* currentStageSettings;
    return {
      name: workerNames.watch,
      main: import.meta.url,
      workersDev: false,
      compatibility: {
        date: "2026-09-01",
        // Without the second, Cloudflare refuses (error 1042) a request to a Worker of the same
        // account by its public address.
        flags: ["nodejs_compat", "global_fetch_strictly_public"],
      },
      observability: workerObservability(production),
    };
  }),
  Effect.gen(function* siteWatch() {
    const { workersDevOrigin } = yield* currentStageSettings;
    const report = createPostHogExceptionReporter({
      apiKey: yield* Config.String("POSTHOG_PROJECT_KEY").pipe(
        Config.withDefault("")
      ),
      fetch: globalThis.fetch,
    });
    yield* Cloudflare.Workers.cron(SITE_WATCH_CRON, () =>
      watchSite({
        origin: workersDevOrigin,
        fetch: globalThis.fetch,
        report,
      }).pipe(Effect.provide(structuredLogging))
    );
    return {};
  }).pipe(Effect.provide(Cloudflare.Workers.CronEventSourceLive))
) {}
