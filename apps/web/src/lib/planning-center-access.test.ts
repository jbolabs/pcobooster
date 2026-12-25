import type { FeatureAccess } from "@pcobooster/planning-center-models/access";
import { describe, expect, it } from "vitest";

import {
  canEditPlans,
  planAccessLabel,
  visibleFeatureAccess,
} from "@/lib/planning-center-access";

const entry = (
  feature: FeatureAccess["feature"],
  availability: FeatureAccess["availability"]
): FeatureAccess => ({
  feature,
  label: feature,
  availability,
  detail: "",
  ask: null,
});

const limited = [
  entry("plans", "full"),
  entry("scheduling", "limited"),
  entry("songs", "none"),
];

describe(visibleFeatureAccess, () => {
  it("leaves out flagged features this visitor's flags hide", () => {
    expect(
      visibleFeatureAccess(limited, {
        people: true,
        chordCharts: false,
        practice: false,
        assistant: false,
      }).map((item) => item.feature)
    ).toStrictEqual(["plans", "scheduling"]);
    expect(
      visibleFeatureAccess(limited, {
        people: false,
        chordCharts: true,
        practice: false,
        assistant: false,
      }).map((item) => item.feature)
    ).toStrictEqual(["plans", "scheduling", "songs"]);
  });

  it("hides every flagged feature until the flags answer", () => {
    expect(
      visibleFeatureAccess(limited).map((item) => item.feature)
    ).toStrictEqual(["plans", "scheduling"]);
  });
});

describe(canEditPlans, () => {
  it("offers changes when the permissions couldn't be read, but not while they load", () => {
    const unread = { snapshot: null, demo: false };
    expect(canEditPlans({ ...unread, status: "error" }, "501")).toBeTruthy();
    expect(canEditPlans({ ...unread, status: "loading" }, "501")).toBeFalsy();
  });

  it("never offers changes in the read-only demo", () => {
    expect(
      canEditPlans({ snapshot: null, demo: true, status: "error" }, "501")
    ).toBeFalsy();
  });
});

describe(planAccessLabel, () => {
  const viewer = {
    level: "Viewer" as const,
    scheduleAllTeams: false,
    scheduleLedTeams: false,
    editPlans: false,
  };
  const scheduler = {
    ...viewer,
    level: "Scheduler" as const,
    scheduleLedTeams: true,
  };
  const editor = {
    level: "Editor" as const,
    scheduleAllTeams: true,
    scheduleLedTeams: true,
    editPlans: true,
  };

  it("holds nothing back from an Editor", () => {
    expect(planAccessLabel("assign", editor)).toBeNull();
    expect(planAccessLabel("lineup", editor)).toBeNull();
    expect(planAccessLabel("plan", editor)).toBeNull();
    expect(planAccessLabel("times", editor)).toBeNull();
  });

  it("tells a Viewer that the plan is view only", () => {
    expect(planAccessLabel("lineup", viewer)).toBe("View only");
    expect(planAccessLabel("plan", viewer)).toBe("View only");
    expect(planAccessLabel("times", viewer)).toBe("View only");
  });

  it("tells a Scheduler what still needs more access", () => {
    expect(planAccessLabel("assign", scheduler)).toBe(
      "You can schedule only the teams you lead"
    );
    expect(planAccessLabel("lineup", scheduler)).toBe(
      "You can schedule only the teams you lead"
    );
    expect(planAccessLabel("plan", scheduler)).toBe("View only");
    expect(planAccessLabel("times", scheduler)).toBe(
      "Service times need Editor access"
    );
  });

  it("stays quiet on views that change nothing", () => {
    expect(planAccessLabel("overview", viewer)).toBeNull();
    expect(planAccessLabel("brief", viewer)).toBeNull();
  });
});
