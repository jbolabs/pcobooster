import { S3Client } from "bun";
/**
 * Production's update bucket over R2's S3 API, the only one that accepts the bucket-scoped token
 * `alchemy.ci.ts` gives GitHub's iOS release environments.
 */
import { Data, Effect } from "effect";

import type { ReleaseBucket } from "../../apps/mobile/scripts/updates/store-release";

class UpdateBucketError extends Data.TaggedError("UpdateBucketError")<{
  readonly operation: string;
  readonly key: string;
  readonly cause: unknown;
}> {}

export interface UpdateBucketLocation {
  readonly endpoint: string;
  readonly bucket: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
}

export const updateBucket = (
  location: UpdateBucketLocation
): ReleaseBucket<UpdateBucketError, never> => {
  const client = new S3Client({ ...location, region: "auto" });
  const attempt = <A>(operation: string, key: string, run: () => Promise<A>) =>
    Effect.tryPromise({
      try: run,
      catch: (cause) => new UpdateBucketError({ operation, key, cause }),
    });
  const has = (key: string) =>
    attempt("find", key, async () => await client.exists(key));
  return {
    has,
    readText: (key) =>
      has(key).pipe(
        Effect.flatMap((exists) =>
          exists
            ? attempt("read", key, async () => await client.file(key).text())
            : Effect.succeed(null)
        )
      ),
    put: (key, body, contentType) =>
      attempt(
        "write",
        key,
        async () => await client.write(key, body, { type: contentType })
      ).pipe(Effect.asVoid),
  };
};
