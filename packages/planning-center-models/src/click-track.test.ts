import { clickTrack } from "@pcobooster/planning-center-models/click-track";
import { describe, expect, it } from "vitest";

describe(clickTrack, () => {
  it("clicks each beat, louder on the first", () => {
    expect(clickTrack(120, "4/4")).toStrictEqual({
      secondsPerClick: 0.5,
      bar: ["bar", "beat", "beat", "beat"],
    });
    expect(clickTrack(60, "3/4")?.bar).toStrictEqual(["bar", "beat", "beat"]);
  });

  it("reads a slow 6/8 tempo as the big beats and a fast one as eighth notes", () => {
    const bar = ["bar", "between", "between", "beat", "between", "between"];
    expect(clickTrack(50, "6/8")).toStrictEqual({ secondsPerClick: 0.4, bar });
    expect(clickTrack(150, "6/8")).toStrictEqual({ secondsPerClick: 0.4, bar });
  });

  it("counts four when the meter is missing, and has no click without a tempo", () => {
    expect(clickTrack(60, null)?.bar).toHaveLength(4);
    expect(clickTrack(null, "4/4")).toBeNull();
    expect(clickTrack(0, "4/4")).toBeNull();
  });
});
