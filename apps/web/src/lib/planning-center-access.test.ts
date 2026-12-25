import type { FeatureAccess } from "@pcobooster/planning-center-models/access";
import { describe, expect, it } from "vitest";

import {
  accessFingerprint,
  parseAccessReviewDismissals,
  planAccessLabel,
  recordAccessReviewDismissal,
  shouldPromptAccessReview,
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

describe(shouldPromptAccessReview, () => {
  it("never prompts when everything is available", () => {
    expect(
      shouldPromptAccessReview({
        features: [entry("plans", "full")],
        accountId: "account-1",
        dismissalsRaw: null,
      })
    ).toBeFalsy();
  });

  it("prompts until the account dismisses this exact access", () => {
    const dismissed = recordAccessReviewDismissal(
      null,
      "account-1",
      accessFingerprint(limited)
    );

    expect(
      shouldPromptAccessReview({
        features: limited,
        accountId: "account-1",
        dismissalsRaw: null,
      })
    ).toBeTruthy();
    expect(
      shouldPromptAccessReview({
        features: limited,
        accountId: "account-1",
        dismissalsRaw: dismissed,
      })
    ).toBeFalsy();
    expect(
      shouldPromptAccessReview({
        features: limited,
        accountId: "account-2",
        dismissalsRaw: dismissed,
      })
    ).toBeTruthy();
  });

  it("prompts again when the account's access changes", () => {
    const dismissed = recordAccessReviewDismissal(
      null,
      "account-1",
      accessFingerprint(limited)
    );

    expect(
      shouldPromptAccessReview({
        features: [entry("plans", "full"), entry("scheduling", "none")],
        accountId: "account-1",
        dismissalsRaw: dismissed,
      })
    ).toBeTruthy();
  });
});

describe(parseAccessReviewDismissals, () => {
  it("ignores unreadable storage", () => {
    expect(parseAccessReviewDismissals("{not json")).toStrictEqual({});
    expect(parseAccessReviewDismissals('{"a":1}')).toStrictEqual({});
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
