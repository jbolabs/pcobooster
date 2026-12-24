/**
 * Publishes one prepared iOS update into the application stack's update bucket
 * (`apps/server/src/mobile-update-bucket.ts`). `bun run ios:update` prepares and signs the release,
 * then deploys this stack with the operator's Alchemy login; never run it by hand. It stores every
 * file not already stored, after checking its bytes still hash to what was signed, and then, last,
 * the answer phones of the runtime version get, TestFlight testers' included. The API Worker serves that answer as soon as it is
 * written. Redeploying the same release changes nothing.
 */
import { readFileSync } from "node:fs";

import * as Cloudflare from "@alchemy.run/cloudflare";
import {
  assetKey,
  decodePublishedUpdate,
  publishedUpdateKey,
} from "@pcobooster/contracts/mobile-updates";
import * as Alchemy from "alchemy";
import * as State from "alchemy/State";
import { Config, Effect, Layer, Result } from "effect";

import {
  decodePreparedRelease,
  RELEASE_VARIABLE,
} from "./apps/mobile/scripts/updates/prepared-release";
import type { PreparedRelease } from "./apps/mobile/scripts/updates/prepared-release";
import { sha256Base64Url } from "./apps/mobile/scripts/updates/update-manifest";

const PublishMobileUpdate = Alchemy.Action(
  "PublishMobileUpdate",
  Effect.gen(function* publisher() {
    const stage = yield* Alchemy.Stage;
    const bucket = yield* Cloudflare.R2.ReadWriteBucket(
      yield* Cloudflare.R2.Bucket.ref("MobileUpdates", {
        stack: "pcobooster",
        stage,
      })
    );
    return Effect.fn("publishMobileUpdate")(function* publish(
      release: PreparedRelease
    ) {
      const json = { httpMetadata: { contentType: "application/json" } };
      if (release._tag === "Promote") {
        const tried = yield* bucket.get(
          publishedUpdateKey(release.runtimeVersion, "testers")
        );
        const record = tried === null ? null : yield* tried.text();
        const answer = record === null ? null : decodePublishedUpdate(record);
        if (
          record === null ||
          answer === null ||
          Result.isFailure(answer) ||
          answer.success._tag !== "Update" ||
          answer.success.updateId !== release.updateId
        ) {
          return yield* Effect.die(
            new Error(
              `Testers no longer have update ${release.updateId}. Nothing was changed.`
            )
          );
        }
        yield* bucket.put(
          publishedUpdateKey(release.runtimeVersion),
          record,
          json
        );
        return {
          runtimeVersion: release.runtimeVersion,
          summary: `update ${release.updateId} to everyone`,
        };
      }
      for (const upload of release.uploads) {
        const bytes = readFileSync(upload.path);
        if (sha256Base64Url(bytes) !== upload.hash) {
          return yield* Effect.die(
            new Error(
              `${upload.path} changed after it was signed; publish again.`
            )
          );
        }
        const key = assetKey(upload.hash);
        // Stored assets never change: their key is their hash.
        if ((yield* bucket.head(key)) === null) {
          yield* bucket.put(key, bytes, {
            httpMetadata: { contentType: upload.contentType },
          });
        }
      }
      // Testers first, so an older testers' answer never outlives one for everyone.
      const audiences =
        release.audience === "testers"
          ? (["testers"] as const)
          : (["testers", "everyone"] as const);
      for (const audience of audiences) {
        yield* bucket.put(
          publishedUpdateKey(release.runtimeVersion, audience),
          release.record,
          json
        );
      }
      return {
        runtimeVersion: release.runtimeVersion,
        summary: release.summary,
      };
    });
  }).pipe(Effect.provide(Cloudflare.R2.ReadWriteBucketLocal))
);

export default Alchemy.Stack(
  "pcobooster-mobile-updates",
  {
    providers: Cloudflare.providers(),
    state: Layer.unwrap(
      Alchemy.Stage.pipe(
        Effect.map((stage) =>
          stage === "local" ? State.localState() : Cloudflare.state()
        )
      )
    ),
  },
  Effect.gen(function* mobileUpdates() {
    const stage = yield* Alchemy.Stage;
    const release = decodePreparedRelease(
      readFileSync(yield* Config.String(RELEASE_VARIABLE), "utf-8")
    );
    if (release.stage !== stage) {
      return yield* Effect.die(
        new Error(
          `This release was prepared for ${release.stage}, not ${stage}.`
        )
      );
    }
    return yield* PublishMobileUpdate(release);
  })
);
