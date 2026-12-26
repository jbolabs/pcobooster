import type { PlanFile } from "@pcobooster/contracts/http/plan-files";
import { createOptimisticBasicPlanItem } from "@pcobooster/planning-center-models/plan-item-order";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { describe, expect, it } from "vitest";

import { filesToSave, savedFilePlace } from "./saved-files";

const ids = { serviceTypeId: "11", planId: "22" };
const song: PlanItem = {
  ...createOptimisticBasicPlanItem("4", "item", 1),
  itemType: "song",
  song: {
    id: "s1",
    title: "Morning Light",
    author: "",
    themes: "",
    lastScheduledAt: null,
  },
  arrangement: {
    id: "a1",
    name: "Default",
    sequence: [],
    length: null,
    archivedAt: null,
  },
};
const file = (name: string, overrides: Partial<PlanFile> = {}): PlanFile => ({
  id: name,
  name,
  filename: name,
  contentType: "",
  fileType: "",
  providerType: "AttachmentS3",
  size: 100,
  hasPreview: false,
  downloadable: true,
  streamable: true,
  ownerType: "Arrangement",
  ownerId: "a1",
  ...overrides,
});
const names = (files: readonly PlanFile[]) => files.map((entry) => entry.name);

describe(filesToSave, () => {
  it("keeps recordings and leaves out files Planning Center doesn't let people download", () => {
    const files = [
      file("demo.mp3"),
      file("licensed.mp3", { downloadable: false }),
      file("huge.wav", { size: 200_000_000 }),
      file("other-song.mp3", { ownerId: "a9" }),
    ];
    expect(names(filesToSave(files, [song], () => true))).toStrictEqual([
      "demo.mp3",
    ]);
  });

  it("keeps a PDF chart only for a song without chart text", () => {
    const files = [
      file("demo.mp3"),
      file("chart.pdf", { contentType: "application/pdf" }),
    ];
    expect(names(filesToSave(files, [song], () => false))).toStrictEqual([
      "demo.mp3",
      "chart.pdf",
    ]);
    expect(names(filesToSave(files, [song], () => true))).toStrictEqual([
      "demo.mp3",
    ]);
  });

  it("saves a file once when the song is in the plan twice", () => {
    const again = { ...song, id: "5" };
    expect(
      names(filesToSave([file("demo.mp3")], [song, again], () => true))
    ).toStrictEqual(["demo.mp3"]);
  });
});

describe(savedFilePlace, () => {
  it("gives a recording without an extension one the system player can read", () => {
    const { name } = savedFilePlace(
      ids,
      file("Demo", { contentType: "audio/mpeg" })
    );
    expect(name).toBe("Demo.mp3");
  });
});
