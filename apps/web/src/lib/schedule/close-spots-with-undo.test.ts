import { describe, expect, it } from "vitest";

import { spotsToClose } from "@/lib/schedule/close-spots-with-undo";

const drums = { id: "drums", teamId: "band", name: "Drums" };

describe(spotsToClose, () => {
  it("closes the spots usually left open with the rest, so none takes their place", () => {
    expect(
      spotsToClose({ ...drums, neededCount: 1, usuallyOpenCount: 2 })
    ).toBe(3);
  });

  it("leaves a decline its own spot", () => {
    expect(
      spotsToClose({
        ...drums,
        neededCount: 2,
        declinedPeople: [
          {
            personId: "p1",
            planPersonId: "pp1",
            name: "Sam Rivera",
            photoThumbnailUrl: null,
            reason: null,
          },
        ],
      })
    ).toBe(1);
  });
});
