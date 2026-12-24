import { describe, expect, it } from "vitest";

import { returnHostLabel } from "./assistant-request";

describe(returnHostLabel, () => {
  it.each([
    ["https://claude.ai/api/mcp/auth_callback", "claude.ai"],
    ["https://claude.ai.evil.example/cb", "claude.ai.evil.example"],
    ["https://claude.ai@evil.example/cb", "evil.example"],
    ["http://localhost:53121/callback", "an app on this computer"],
    ["http://127.0.0.1:53121/callback", "an app on this computer"],
    ["not a url", null],
  ])("reads %s as %s", (redirectUri, label) => {
    expect(returnHostLabel(redirectUri)).toBe(label);
  });
});
