import { Schema } from "effect";

import builds from "../../apps/mobile/released-builds.json" with { type: "json" };

/**
 * The iPhone builds people have, oldest first. An update reaches a build only when their runtime
 * versions match (docs/ci-cd.md#which-builds-an-update-reaches), so add each build here when it
 * reaches TestFlight, with the runtime version its release printed.
 */
export const releasedBuildsSchema = Schema.Array(
  Schema.Struct({
    version: Schema.String,
    build: Schema.Number,
    /** The commit it was built from. */
    revision: Schema.String,
    runtimeVersion: Schema.String,
  })
);
export type ReleasedBuild = (typeof releasedBuildsSchema.Type)[number];

export const releasedBuilds: readonly ReleasedBuild[] =
  Schema.decodeUnknownSync(releasedBuildsSchema)(builds);

export const buildName = ({ version, build }: ReleasedBuild): string =>
  `${version} (${build})`;
