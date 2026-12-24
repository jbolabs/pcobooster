import { describe, expect, it } from "vitest";

import { overviewColumns } from "@/components/schedule/plan-overview-columns";

describe(overviewColumns, () => {
  it("puts files under people on an ordinary Sunday", () => {
    expect(overviewColumns({ people: 6, songs: 4, times: 3 })).toStrictEqual([
      ["people", "files"],
      ["songs", "times"],
    ]);
  });

  it("fills the space beside a long team list", () => {
    expect(overviewColumns({ people: 15, songs: 4, times: 3 })).toStrictEqual([
      ["people"],
      ["songs", "times", "files"],
    ]);
  });

  it("fills the space beside a long song list", () => {
    expect(overviewColumns({ people: 1, songs: 10, times: 3 })).toStrictEqual([
      ["people", "times", "files"],
      ["songs"],
    ]);
  });
});
