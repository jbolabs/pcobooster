import { describe, expect, it } from "vitest";

import {
  addPosition,
  buildPlanMemberPositionId,
  positionsToAdd,
  withPosition,
} from "./add-position";
import type { TeamPositionGroup } from "./types";

const group = (
  teamId: string,
  teamName: string,
  positions: Record<string, string>
): TeamPositionGroup => ({
  teamId,
  teamName,
  positions: Object.entries(positions).map(([id, name]) => ({
    id,
    name,
    teamId,
  })),
});

const band = group("1", "Band", { drums: "Drums", keys: "Keys" });
const vocals = group("2", "Vocals", { alto: "Alto", tenor: "Tenor" });

const namesOf = (groups: readonly TeamPositionGroup[]) =>
  groups.map(({ teamName, positions }) => [
    teamName,
    ...positions.map(({ name }) => name),
  ]);

describe(addPosition, () => {
  it("brings in a team that isn't on the plan, in name order", () => {
    const { groups, position } = addPosition([vocals], {
      teamId: "1",
      teamName: "Band",
      name: "Keys",
      id: "keys",
    });
    expect(namesOf(groups)).toStrictEqual([
      ["Band", "Keys"],
      ["Vocals", "Alto", "Tenor"],
    ]);
    expect(position).toMatchObject({ id: "keys", source: "team_position" });
  });

  it("adds a typed name to its team as a one-off", () => {
    const { groups, position } = addPosition([band], {
      teamId: "1",
      teamName: "Band",
      name: " Cello ",
    });
    expect(namesOf(groups)).toStrictEqual([["Band", "Cello", "Drums", "Keys"]]);
    expect(position.source).toBe("custom");
  });

  it("opens the position that is already there", () => {
    const { groups, position } = addPosition([band], {
      teamId: "1",
      teamName: "Band",
      name: "keys",
    });
    expect(namesOf(groups)).toStrictEqual([["Band", "Drums", "Keys"]]);
    expect(position.id).toBe("keys");
  });
});

describe(buildPlanMemberPositionId, () => {
  it("matches the id the API gives a position only the plan names", () => {
    expect(buildPlanMemberPositionId("t", "  Lead Vocals ")).toBe(
      "plan-member-position:t:lead%20vocals"
    );
  });
});

describe(withPosition, () => {
  it("brings back a position and its team after a refetch dropped them", () => {
    const { groups, position } = addPosition([vocals], {
      teamId: "1",
      teamName: "Band",
      name: "Keys",
      id: "keys",
    });
    expect(namesOf(withPosition([vocals], position, "Band"))).toStrictEqual([
      ["Band", "Keys"],
      ["Vocals", "Alto", "Tenor"],
    ]);
    expect(namesOf(withPosition(groups, position, "Band"))).toStrictEqual([
      ["Band", "Keys"],
      ["Vocals", "Alto", "Tenor"],
    ]);
  });
});

describe(positionsToAdd, () => {
  const onPlan = [group("1", "Band", { needed: "drums" })];

  it("offers the teams that aren't on the plan", () => {
    const offered = positionsToAdd([band, vocals], onPlan, {
      teamId: null,
      search: "",
    });
    expect(namesOf(offered)).toStrictEqual([["Vocals", "Alto", "Tenor"]]);
  });

  it("offers what one team doesn't have on the plan yet", () => {
    const offered = positionsToAdd([band, vocals], onPlan, {
      teamId: "1",
      search: "",
    });
    expect(namesOf(offered)).toStrictEqual([["Band", "Keys"]]);
  });

  it("finds a position by its own name or its team's", () => {
    const [byName, byTeam] = ["TEN", "band"].map((search) =>
      namesOf(positionsToAdd([band, vocals], [], { teamId: null, search }))
    );
    expect(byName).toStrictEqual([["Vocals", "Tenor"]]);
    expect(byTeam).toStrictEqual([["Band", "Drums", "Keys"]]);
  });
});
