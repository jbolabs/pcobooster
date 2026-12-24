import { getSongDetailsForAssistant } from "@pcobooster/api/modules/assistant/song-details";
import type { JsonObject } from "@pcobooster/planning-center-models/json";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

const NOW = new Date("2026-10-01T19:00:00Z");

const arrangement = (id: string, attributes: JsonObject): PCResource => ({
  type: "Arrangement",
  id,
  attributes,
});

const schedule = (id: string, sortDate: string, key: string): PCResource => ({
  type: "SongSchedule",
  id,
  attributes: {
    plan_sort_date: sortDate,
    service_type_name: "Sunday",
    key_name: key,
  },
});

const read = async (lyrics: boolean) =>
  await Effect.runPromise(
    getSongDetailsForAssistant({ songIds: ["1", "1"], lyrics }, NOW, {
      resolveTimeZone: Effect.succeed("America/Los_Angeles"),
      songs: {
        getSong: (id) =>
          Effect.succeed({
            type: "Song",
            id,
            attributes: { title: "Abide", author: "A. Writer", themes: "Rest" },
          }),
        getSongArrangementsWithKeys: () =>
          Effect.succeed({
            data: [
              arrangement("a1", {
                name: "Acoustic",
                bpm: 72,
                meter: "4/4",
                length: 280,
                sequence: ["Verse 1", "Chorus"],
                lyrics: "Fictional words",
              }),
              arrangement("a2", {
                name: "Old",
                archived_at: "2025-01-01T00:00:00Z",
              }),
            ],
            included: [],
          }),
        getSongSchedules: () =>
          Effect.succeed({
            data: [
              schedule("3", "2026-10-11T17:00:00Z", "G"),
              schedule("2", "2026-09-13T04:00:00Z", "A"),
              schedule("1", "2026-05-03T17:00:00Z", "G"),
            ],
            truncated: false,
          }),
      },
    })
  );

describe(getSongDetailsForAssistant, () => {
  it("counts past plans apart from upcoming ones, on the church's calendar", async () => {
    await expect(read(false)).resolves.toStrictEqual([
      {
        id: "1",
        title: "Abide",
        author: "A. Writer",
        themes: "Rest",
        timesInPastYear: 2,
        timesTruncated: false,
        keysUsed: ["G", "A"],
        upcoming: [{ date: "2026-10-11", service: "Sunday", key: "G" }],
        recent: [
          { date: "2026-09-12", service: "Sunday", key: "A" },
          { date: "2026-05-03", service: "Sunday", key: "G" },
        ],
        arrangements: [
          {
            name: "Acoustic",
            bpm: 72,
            meter: "4/4",
            keys: [],
            lengthSeconds: 280,
            sequence: ["Verse 1", "Chorus"],
          },
        ],
      },
    ]);
  });

  it("includes lyrics only when asked", async () => {
    const [song] = await read(true);

    expect(song?.arrangements[0]?.lyrics).toBe("Fictional words");
  });
});
