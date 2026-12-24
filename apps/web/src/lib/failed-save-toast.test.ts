import { Forbidden } from "@pcobooster/contracts/faults/forbidden";
import { InvalidInput } from "@pcobooster/contracts/faults/invalid-input";
import { RateLimited } from "@pcobooster/contracts/faults/rate-limited";
import { describe, expect, it } from "vitest";

import { isWorthRetrying } from "./failed-save-toast";

describe("offering to save again", () => {
  it.each([
    [
      new RateLimited({
        message: "Too many requests",
        service: "Planning Center",
      }),
      true,
    ],
    [new TypeError("Failed to fetch"), true],
    [new Forbidden({ message: "No access" }), false],
    [new InvalidInput({ message: "Too long" }), false],
  ])("after %s: %s", (failure, offered) => {
    expect(isWorthRetrying(failure)).toBe(offered);
  });
});
