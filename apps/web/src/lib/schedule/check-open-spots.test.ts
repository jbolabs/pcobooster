import type { TeamPositionGroup } from "@pcobooster/planning-center-models/types";
import { toast } from "sonner";
import { afterEach, describe, expect, it } from "vitest";

import { checkOpenSpots } from "./check-open-spots";

const planWithDrums = (neededCount: number): TeamPositionGroup[] => [
  {
    teamId: "band",
    teamName: "Band",
    positions: [{ id: "drums", name: "Drums", teamId: "band", neededCount }],
  },
];

const undone = {
  serviceTypeId: "type-1",
  planId: "plan-1",
  before: planWithDrums(2),
  seats: [{ teamId: "band", positionId: "drums", positionName: "Drums" }],
};

describe(checkOpenSpots, () => {
  afterEach(() => {
    toast.dismiss();
  });

  it.each([
    { open: 2, titles: [] },
    { open: 1, titles: ["Check open spots: Drums"] },
  ])("shows $titles when $open of 2 are open after", async (example) => {
    await checkOpenSpots(
      [undone],
      async () => await Promise.resolve(planWithDrums(example.open))
    );

    expect(toast.getToasts()).toMatchObject(
      example.titles.map((title) => ({ title }))
    );
  });

  it("says so when the plan can't be read", async () => {
    await checkOpenSpots(
      [undone],
      async () => await Promise.reject(new Error("offline"))
    );

    expect(toast.getToasts()).toMatchObject([
      { title: "Couldn't check that the open spots came back" },
    ]);
  });
});
