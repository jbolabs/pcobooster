import { describe, expect, it } from "vitest";

import { updateFit } from "./ios-update-fit";
import type { NativeLayer } from "./ios-update-fit";

const layer = (
  runtimeVersion: string,
  fingerprintSources: NativeLayer["fingerprintSources"]
): NativeLayer => ({ runtimeVersion, fingerprintSources });

const video = (version: string) => ({
  type: "package",
  name: "expo-video",
  version,
  filePath: `node_modules/.bun/expo-video@${version}/package.json`,
  hash: `video-${version}`,
});
const appConfig = (hash: string) => ({
  type: "file",
  filePath: "app.config.ts",
  hash,
});

describe("how a pull request reaches phones", () => {
  it("goes over the air when the runtime version is the same", () => {
    expect(
      updateFit(
        layer("a", [appConfig("one"), video("58.0.12")]),
        layer("a", [appConfig("one"), video("58.0.12")])
      )
    ).toStrictEqual({ fits: true, changes: [] });
  });

  it("needs a build, and names each native change, when it differs", () => {
    expect(
      updateFit(
        layer("a", [
          appConfig("one"),
          video("58.0.12"),
          { type: "package", name: "expo-print", version: "1.0.0", hash: "p" },
        ]),
        layer("b", [
          appConfig("two"),
          video("58.1.0"),
          { type: "package", name: "expo-audio", version: "2.0.0", hash: "q" },
        ])
      )
    ).toStrictEqual({
      fits: false,
      changes: [
        "app.config.ts changed",
        "expo-audio added",
        "expo-print removed",
        "expo-video 58.0.12 to 58.1.0",
      ],
    });
  });
});
