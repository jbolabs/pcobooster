import { describe, expect, it } from "vitest";

import { withLastingWrites } from "@/lib/lasting-writes";

const KILOBYTE = 1024;

describe(withLastingWrites, () => {
  it("lets removing an item finish after the tab closes", () => {
    expect(withLastingWrites({ method: "DELETE" })).toStrictEqual({
      method: "DELETE",
      keepalive: true,
    });
  });

  it("lets a small edit finish after the tab closes", () => {
    const body = new Uint8Array(KILOBYTE);
    expect(withLastingWrites({ method: "PATCH", body })).toStrictEqual({
      method: "PATCH",
      body,
      keepalive: true,
    });
  });

  it("sends a large chart the ordinary way, which browsers don't refuse", () => {
    const body = new Uint8Array(70 * KILOBYTE);
    expect(withLastingWrites({ method: "PATCH", body })).toStrictEqual({
      method: "PATCH",
      body,
    });
  });

  it("lets reads end with the page", () => {
    expect(withLastingWrites({ method: "GET" })).toStrictEqual({
      method: "GET",
    });
  });
});
