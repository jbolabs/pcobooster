/**
 * Writes one prepared release into a stage's update bucket: files first, after checking their bytes
 * still hash to what was signed, and the answer phones get last. The API Worker serves that answer
 * as soon as it is written. Storing the same release again changes nothing.
 */
import { readFileSync } from "node:fs";

import {
  assetKey,
  decodePublishedUpdate,
  publishedUpdateKey,
} from "@pcobooster/contracts/mobile-updates";
import { Effect, Result } from "effect";

import type { PreparedRelease } from "./prepared-release";
import { sha256Base64Url } from "./update-manifest";

/** The bucket operations a release needs, over Alchemy on a Mac and over S3 on GitHub. */
export interface ReleaseBucket<E, R> {
  readonly has: (key: string) => Effect.Effect<boolean, E, R>;
  readonly readText: (key: string) => Effect.Effect<string | null, E, R>;
  readonly put: (
    key: string,
    body: string | Uint8Array,
    contentType: string
  ) => Effect.Effect<void, E, R>;
}

export interface StoredRelease {
  readonly runtimeVersion: string;
  readonly summary: string;
}

type Publish = Extract<PreparedRelease, { readonly _tag: "Publish" }>;
type Promote = Extract<PreparedRelease, { readonly _tag: "Promote" }>;

const JSON_TYPE = "application/json";

const isUpdate = (record: string, updateId: string): boolean => {
  const answer = decodePublishedUpdate(record);
  return (
    Result.isSuccess(answer) &&
    answer.success._tag === "Update" &&
    answer.success.updateId === updateId
  );
};

const promote = Effect.fn("promoteRelease")(function* promote<E, R>(
  bucket: ReleaseBucket<E, R>,
  { runtimeVersion, updateId }: Promote
) {
  const record = yield* bucket.readText(
    publishedUpdateKey(runtimeVersion, "testers")
  );
  if (record === null || !isUpdate(record, updateId)) {
    return yield* Effect.die(
      new Error(
        `Testers no longer have update ${updateId}. Nothing was changed.`
      )
    );
  }
  yield* bucket.put(publishedUpdateKey(runtimeVersion), record, JSON_TYPE);
  return { runtimeVersion, summary: `update ${updateId} to everyone` };
});

const publish = Effect.fn("publishRelease")(function* publish<E, R>(
  bucket: ReleaseBucket<E, R>,
  release: Publish
) {
  for (const upload of release.uploads) {
    const bytes = readFileSync(upload.path);
    if (sha256Base64Url(bytes) !== upload.hash) {
      return yield* Effect.die(
        new Error(`${upload.path} changed after it was signed; publish again.`)
      );
    }
    const key = assetKey(upload.hash);
    // Stored assets never change: their key is their hash.
    if (!(yield* bucket.has(key))) {
      yield* bucket.put(key, bytes, upload.contentType);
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
      JSON_TYPE
    );
  }
  return { runtimeVersion: release.runtimeVersion, summary: release.summary };
});

export const storeRelease = <E, R>(
  bucket: ReleaseBucket<E, R>,
  release: PreparedRelease
): Effect.Effect<StoredRelease, E, R> =>
  release._tag === "Promote"
    ? promote(bucket, release)
    : publish(bucket, release);
