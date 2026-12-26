import { describe, expect, it } from "vitest";

import { arrangementLabelOf, headerLabel } from "./plan-item-labels";

const named = (name: string) => ({
  arrangement: { name },
});

describe(arrangementLabelOf, () => {
  it("leaves out the name Planning Center gives every first arrangement", () => {
    expect(
      ["Default Arrangement", "default", "Acoustic", "Default (Live)"].map(
        (name) => arrangementLabelOf(named(name))
      )
    ).toStrictEqual(["", "", "Acoustic", "Default (Live)"]);
  });
});

describe(headerLabel, () => {
  it.each([
    ["*** MORNING SERVICE ***", "MORNING SERVICE"],
    ["--- Worship", "Worship"],
    ["===Message===", "Message"],
    ["Pre-service", "Pre-service"],
    ["*optional", "*optional"],
    ["Response - 10 min", "Response - 10 min"],
    ["********", "********"],
  ])("reads %s as %s", (title, label) => {
    expect(headerLabel(title)).toBe(label);
  });
});
