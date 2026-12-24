import type { AppleAppStoreEnvironment } from "expo-application";
import { describe, expect, it } from "vitest";

import { nameUpdateAudience } from "./update-audience";

/** What a phone that already holds `before` sends after launching in `environment`. */
const paramsAfterLaunch = async (
  environment: AppleAppStoreEnvironment,
  before: Record<string, string>
) => {
  const params = new Map(Object.entries(before));
  await nameUpdateAudience({
    environment: async () => await Promise.resolve(environment),
    setParam: async (key, value) => {
      if (value === null) {
        params.delete(key);
      } else {
        params.set(key, value);
      }
      await Promise.resolve();
    },
  });
  return Object.fromEntries(params);
};

describe(nameUpdateAudience, () => {
  it("marks TestFlight installs, clears App Store ones, and keeps the last answer when unknown", async () => {
    const testers = { audience: "testers" };
    const results = await Promise.all([
      paramsAfterLaunch("sandbox", {}),
      paramsAfterLaunch("production", testers),
      paramsAfterLaunch(null, testers),
    ]);
    expect(results).toStrictEqual([testers, {}, testers]);
  });
});
