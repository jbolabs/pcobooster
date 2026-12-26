import type {
  TeamPosition,
  TeamPositionGroup,
} from "@pcobooster/planning-center-models/types";
import {
  allOpenSlots,
  foldUsuallyOpen,
  isUsuallyLeftOpen,
  usualSpots,
  usualStaffing,
  usuallyOpenPart,
} from "@pcobooster/planning-center-models/usual-staffing";
import { describe, expect, it } from "vitest";

/** `[people on it, spots open]` by position name. */
const plan = (
  positions: Record<string, [filled: number, open: number]>,
  idPrefix = ""
): TeamPositionGroup[] => [
  {
    teamId: "band",
    teamName: "Band",
    positions: Object.entries(positions).map(([name, [filled, open]]) => ({
      id: `${idPrefix}${name}`,
      name,
      teamId: "band",
      filledConfirmedCount: filled,
      neededCount: open,
    })),
  },
];

const fold = (
  current: TeamPositionGroup[],
  recent: readonly TeamPositionGroup[][]
) =>
  Object.fromEntries(
    foldUsuallyOpen(current, usualStaffing(recent)).flatMap(({ positions }) =>
      positions.map(({ name, neededCount, usuallyOpenCount = 0 }) => [
        name,
        { open: neededCount, usuallyOpen: usuallyOpenCount },
      ])
    )
  );

describe(foldUsuallyOpen, () => {
  it("counts a spot as open only up to the most people a recent plan had", () => {
    expect(
      fold(plan({ Vocals: [1, 6], Drums: [0, 2], Strings: [0, 3] }), [
        plan({ Vocals: [3, 4], Drums: [1, 1], Strings: [0, 3] }),
        plan({ Vocals: [2, 5], Drums: [0, 2], Strings: [0, 3] }),
        plan({ Vocals: [1, 6], Drums: [1, 1], Strings: [0, 3] }),
      ])
    ).toStrictEqual({
      Vocals: { open: 2, usuallyOpen: 4 },
      Drums: { open: 1, usuallyOpen: 1 },
      Strings: { open: 0, usuallyOpen: 3 },
    });
  });

  it("changes nothing where recent plans filled every spot they asked for", () => {
    const filledWeek = plan({ Vocals: [3, 0], Drums: [1, 0] });
    expect(
      fold(plan({ Vocals: [1, 2], Drums: [0, 1] }), [
        filledWeek,
        filledWeek,
        filledWeek,
      ])
    ).toStrictEqual({
      Vocals: { open: 2, usuallyOpen: 0 },
      Drums: { open: 1, usuallyOpen: 0 },
    });
  });

  it("keeps spots added for this plan open, and positions no recent plan had", () => {
    const week = plan({ Strings: [0, 2], Keys: [1, 0] });
    expect(
      fold(plan({ Strings: [0, 3], Keys: [1, 0], Brass: [0, 2] }), [
        week,
        week,
        week,
      ])
    ).toStrictEqual({
      Strings: { open: 1, usuallyOpen: 2 },
      Keys: { open: 0, usuallyOpen: 0 },
      Brass: { open: 2, usuallyOpen: 0 },
    });
  });

  it("closes a spot added for this plan once someone takes it", () => {
    const week = plan({ Keys: [1, 2] });
    const recent = [week, week, week];
    expect([
      fold(plan({ Keys: [1, 3] }), recent),
      fold(plan({ Keys: [2, 2] }), recent),
    ]).toStrictEqual([
      { Keys: { open: 1, usuallyOpen: 2 } },
      { Keys: { open: 0, usuallyOpen: 2 } },
    ]);
  });

  it("matches a position whose id is new on every plan", () => {
    const [a = [], b = [], c = [], current = []] = ["a", "b", "c", "d"].map(
      (id) => plan({ "Camera 1": [0, 1], Keys: [1, 0] }, id)
    );
    expect(fold(current, [a, b, c])["Camera 1"]).toStrictEqual({
      open: 0,
      usuallyOpen: 1,
    });
  });

  it("counts every spot when fewer than three recent plans had anyone on them", () => {
    const staffed = plan({ Drums: [1, 2] });
    const empty = plan({ Drums: [0, 3] });
    expect(
      fold(plan({ Drums: [0, 3] }), [staffed, staffed, empty, empty])
    ).toStrictEqual({ Drums: { open: 3, usuallyOpen: 0 } });
  });
});

describe(isUsuallyLeftOpen, () => {
  const position: TeamPosition = {
    id: "drums",
    name: "Drums",
    teamId: "band",
    neededCount: 0,
    usuallyOpenCount: 2,
  };

  it("is true only while nobody is on the position, declined it, or is needed", () => {
    expect([
      isUsuallyLeftOpen(position),
      isUsuallyLeftOpen({ ...position, neededCount: 1 }),
      isUsuallyLeftOpen({ ...position, filledPendingCount: 1 }),
      isUsuallyLeftOpen({ ...position, usuallyOpenCount: 0 }),
    ]).toStrictEqual([true, false, false, false]);
  });
});

describe(usuallyOpenPart, () => {
  const position: TeamPosition = {
    id: "vocals",
    name: "Vocals",
    teamId: "band",
    neededCount: 1,
    usuallyOpenCount: 4,
    filledConfirmedCount: 2,
  };

  it("leaves the people and the spots that count behind", () => {
    expect(usuallyOpenPart(position)).toStrictEqual({
      id: "vocals",
      name: "Vocals",
      teamId: "band",
      neededCount: 4,
    });
  });

  it("adds up with the open ones to everything Planning Center asks for", () => {
    expect(allOpenSlots(position)).toBe(5);
  });
});

describe(usualSpots, () => {
  it("offers as many spots as recent plans filled, by team", () => {
    const usual = usualStaffing([
      plan({ Vocals: [3, 1], Drums: [1, 0], Strings: [0, 2] }),
      plan({ Vocals: [2, 2], Drums: [1, 0], Strings: [0, 2] }),
      plan({ Vocals: [2, 2], Drums: [0, 1], Trumpet: [1, 0] }),
    ]);
    const kids: TeamPositionGroup = {
      teamId: "kids",
      teamName: "Kids",
      positions: [{ id: "k1", name: "Teacher", teamId: "kids" }],
    };
    expect(
      usualSpots(usual ?? [], [
        // Trumpet is no longer one of the team's positions.
        ...plan({ Drums: [0, 0], Strings: [0, 0], Vocals: [0, 0] }, "now-"),
        kids,
      ])
    ).toStrictEqual({
      teams: [
        {
          teamId: "band",
          teamName: "Band",
          spots: [
            {
              teamId: "band",
              positionId: "now-Drums",
              positionName: "Drums",
              quantity: 1,
            },
            {
              teamId: "band",
              positionId: "now-Vocals",
              positionName: "Vocals",
              quantity: 3,
            },
          ],
        },
      ],
      splitTeamNames: [],
    });
  });

  it("names a team scheduled by service time instead of offering its spots", () => {
    const usual = usualStaffing([
      plan({ Drums: [1, 0] }),
      plan({ Drums: [1, 0] }),
      plan({ Drums: [1, 0] }),
    ]);
    const split = plan({ Drums: [0, 0] }).map((group) => ({
      ...group,
      splitByTime: true,
    }));
    expect(usualSpots(usual ?? [], split)).toStrictEqual({
      teams: [],
      splitTeamNames: ["Band"],
    });
  });
});
