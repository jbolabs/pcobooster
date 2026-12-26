import { resourceListCodec } from "@pcobooster/api/planning-center/services/shared-read-codecs";
import { describe, expect, it } from "vitest";

const person = { id: "person-1", type: "Person", attributes: { name: "A" } };

describe("shared read codecs", () => {
  it("treats text it does not recognize as a miss", () => {
    expect(resourceListCodec.decode('[{"id":1}]')).toBeNull();
    expect(resourceListCodec.decode("not json")).toBeNull();
    expect(
      resourceListCodec.decode(resourceListCodec.encode([person]))
    ).toStrictEqual([person]);
  });
});
