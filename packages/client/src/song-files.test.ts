import type { PlanFile } from "@pcobooster/contracts/http/plan-files";
import { describe, expect, it } from "vitest";

import { counterpartOf, ownPartOn } from "./song-files";

const file = (id: string, name: string): PlanFile => ({
  id,
  name,
  filename: name,
  contentType: "audio/mpeg",
  fileType: "audio",
  providerType: "Attachment",
  size: 0,
  hasPreview: false,
  downloadable: true,
  streamable: true,
  ownerType: "Arrangement",
  ownerId: "1",
});

describe(ownPartOn, () => {
  const parts = new Map([
    ["1", ["soprano"]],
    ["2", ["alto"]],
    ["3", ["alto", "tenor"]],
  ] as const);

  it("finds the recordings of the voice the reader sings on this plan", () => {
    const schedule = [
      { planId: "10", assignment: "Vocals · Alto - AM" },
      { planId: "20", assignment: "Vocals · Soprano" },
    ];
    expect([...ownPartOn("10", parts, schedule)]).toStrictEqual(["2", "3"]);
    expect([...ownPartOn("20", parts, schedule)]).toStrictEqual(["1"]);
  });
});

describe(counterpartOf, () => {
  it("prefers the same name to the same voice", () => {
    const files = [file("5", "Closer-alt"), file("6", "Alto")];
    const parts = new Map([
      ["4", ["alto"]],
      ["5", ["alto"]],
      ["6", ["alto"]],
    ] as const);
    expect(counterpartOf(files, file("4", "Alto"), parts)?.id).toBe("6");
    expect(counterpartOf(files, file("4", "Opener-alt"), parts)?.id).toBe("5");
  });
});
