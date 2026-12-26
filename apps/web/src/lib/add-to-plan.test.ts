import type { SongHistoryEntry } from "@pcobooster/contracts/http/songs";
import { describe, expect, it } from "vitest";

import { withPlannedSong } from "./add-to-plan";

const sungOn = (planId: string, day: string): SongHistoryEntry => ({
  planId,
  serviceTypeId: "sunday",
  serviceTypeName: "Sunday",
  sortDate: new Date(`${day}T18:00:00Z`),
  keyName: null,
  startingKey: "G",
  arrangementName: null,
});

const planIds = (entries: readonly SongHistoryEntry[]) =>
  entries.map(({ planId }) => planId);

describe("adding a song to a plan", () => {
  it("lists the plan between later and earlier ones", () => {
    const history = {
      entries: [sungOn("feb", "2027-02-07"), sungOn("nov", "2026-11-01")],
      truncated: false,
      lastBefore: null,
    };
    expect(
      planIds(withPlannedSong(history, sungOn("jan", "2027-01-03")).entries)
    ).toStrictEqual(["feb", "jan", "nov"]);
  });

  it("lists a plan once when the song is added to it again", () => {
    const history = {
      entries: [sungOn("jan", "2027-01-03")],
      truncated: false,
      lastBefore: null,
    };
    expect(
      planIds(withPlannedSong(history, sungOn("jan", "2027-01-03")).entries)
    ).toStrictEqual(["jan"]);
  });
});
