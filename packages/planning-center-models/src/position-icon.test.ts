import { resolvePositionIconId } from "@pcobooster/planning-center-models/position-icon";
import { describe, expect, it } from "vitest";

describe(resolvePositionIconId, () => {
  it("maps band positions", () => {
    expect(resolvePositionIconId("Lead Electric Guitar", "Band")).toBe(
      "guitar"
    );
    expect(resolvePositionIconId("Bass Guitar", "Band")).toBe("guitar");
    expect(resolvePositionIconId("Drums", "Band")).toBe("drum");
    expect(resolvePositionIconId("Keys", "Band")).toBe("piano");
    expect(resolvePositionIconId("Pads", "Band")).toBe("piano");
  });

  it("maps guitar roles from split team and position labels", () => {
    expect(resolvePositionIconId("Electric Guitar - Rhythm", "Band")).toBe(
      "guitar"
    );
    expect(resolvePositionIconId("Electric Guitar - Lead", "Band")).toBe(
      "guitar"
    );
    expect(resolvePositionIconId("Rhythm", "Electric Guitar")).toBe("guitar");
    expect(resolvePositionIconId("Lead", "Electric Guitar")).toBe("guitar");
  });

  it("maps percussion and acoustic guitar", () => {
    expect(resolvePositionIconId("Acoustic Guitar", "Band")).toBe("guitar");
    expect(resolvePositionIconId("Percussion", "Band")).toBe("drum");
  });

  it("maps vocal positions", () => {
    expect(resolvePositionIconId("Alto", "Vocals")).toBe("mic-vocal");
    expect(resolvePositionIconId("Male Lead", "Vocals")).toBe("mic-vocal");
    expect(resolvePositionIconId("Soprano", "Vocals")).toBe("mic-vocal");
    expect(resolvePositionIconId("Tenor", "Vocals")).toBe("mic-vocal");
  });

  it("maps audio/visual positions", () => {
    expect(resolvePositionIconId("Camera 1", "Audio/Visual")).toBe("camera");
    expect(resolvePositionIconId("Livestream", "Audio/Visual")).toBe(
      "livestream"
    );
    expect(resolvePositionIconId("Lyrics", "Audio/Visual")).toBe("music-note");
    expect(resolvePositionIconId("Photography", "Audio/Visual")).toBe("camera");
    expect(resolvePositionIconId("Sound", "Audio/Visual")).toBe("sound");
  });

  it("falls back to team category when position name is generic", () => {
    expect(resolvePositionIconId("Team Member", "Band")).toBe("music");
    expect(resolvePositionIconId("Team Member", "Vocals")).toBe("mic-vocal");
    expect(resolvePositionIconId("Team Member", "Audio/Visual")).toBe("camera");
  });

  it("shows people for a role outside music and media", () => {
    expect(resolvePositionIconId("Greeter", "Hospitality")).toBe("people");
  });
});
