/**
 * Publishes one prepared iOS update into the application stack's update bucket
 * (`apps/server/src/mobile-update-bucket.ts`), as `store-release.ts` describes. `bun run ios:update`
 * prepares and signs the release, then deploys this stack with the operator's Alchemy login; never
 * run it by hand.
 */
import { readFileSync } from "node:fs";

import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Alchemy from "alchemy";
import * as State from "alchemy/State";
import { Config, Effect, Layer } from "effect";

import {
  decodePreparedRelease,
  RELEASE_VARIABLE,
} from "./apps/mobile/scripts/updates/prepared-release";
import type { PreparedRelease } from "./apps/mobile/scripts/updates/prepared-release";
import { storeRelease } from "./apps/mobile/scripts/updates/store-release";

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
    return Effect.fn("publishMobileUpdate")((release: PreparedRelease) =>
      storeRelease(
        {
          has: (key) =>
            bucket.head(key).pipe(Effect.map((object) => object !== null)),
          readText: (key) =>
            bucket
              .get(key)
              .pipe(
                Effect.flatMap((object) =>
                  object === null ? Effect.succeed(null) : object.text()
                )
              ),
          put: (key, body, contentType) =>
            bucket.put(key, body, { httpMetadata: { contentType } }),
        },
        release
      )
    );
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
