import type { Schema } from "effect";
import { describe, expect, it } from "vitest";

import { waitsForApproval } from "./ios-release-keys";

const environment = (overrides: Record<string, Schema.Json> = {}): string =>
  JSON.stringify({
    name: "ios-testers",
    protection_rules: [
      { id: 1, type: "required_reviewers", reviewers: [{ type: "User" }] },
      { id: 2, type: "branch_policy" },
    ],
    deployment_branch_policy: {
      protected_branches: false,
      custom_branch_policies: true,
    },
    ...overrides,
  });

describe(waitsForApproval, () => {
  it("accepts only an environment that needs a reviewer and limits its branches", () => {
    expect([
      waitsForApproval(environment()),
      waitsForApproval(
        environment({ protection_rules: [{ id: 2, type: "branch_policy" }] })
      ),
      waitsForApproval(environment({ deployment_branch_policy: null })),
      waitsForApproval("Not Found"),
    ]).toStrictEqual([true, false, false, false]);
  });
});
