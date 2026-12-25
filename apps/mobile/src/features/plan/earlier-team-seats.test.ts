import { makeProductClient } from "@pcobooster/client/product-client";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { makeControlledFixture } from "../../harness/testing/controlled-fixture";
import { loadEarlierTeam } from "./earlier-team-seats";
import { planReads } from "./reads";

const load = async (planId: string, day: string, sourceId: string) => {
  const context = {
    client: makeProductClient({
      url: "https://fixtures.invalid",
      client: "expo",
      credentials: "omit",
      fetch: makeControlledFixture().fetch,
    }),
    scope: "test",
  };
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const ids = { serviceTypeId: "1101", planId };
  const groups = await cache.query(planReads.groups(context, ids));
  return await loadEarlierTeam(
    context,
    cache,
    { ids, date: new Date(`${day}T16:00:00.000Z`), groups },
    { id: sourceId }
  );
};

describe(loadEarlierTeam, () => {
  it("brings the seats still empty on the plan, with whoever had them", async () => {
    const { week, team, choices, suggested } = await load(
      "881261025",
      "2026-10-25",
      "881260927"
    );
    const rows = week.seats.map(({ key, positionName }) => [
      positionName,
      team.get(key)?.name,
      choices.get(key)?.find(({ id }) => id === suggested.get(key))?.fullName,
    ]);

    expect(rows).toStrictEqual([
      ["Acoustic Guitar", "Frankie Turner", "Frankie Turner"],
      ["Drums", "Isaac Fern", "Isaac Fern"],
      ["Electric Guitar", "Avery Woods", "Avery Woods"],
      ["Keys", "Dakota Bennett", "Dakota Bennett"],
      ["Coffee", "Drew Cole", "Drew Cole"],
      ["Coffee", "Elise Moreau", "Elise Moreau"],
      ["Camera", "Frankie Lewis", "Frankie Lewis"],
    ]);
  });

  it("suggests someone else for a seat whose person already declined the plan", async () => {
    const { week, team, choices, suggested } = await load(
      "881261004",
      "2026-10-04",
      "881260927"
    );
    const guitar = week.seats.find(
      ({ positionName }) => positionName === "Electric Guitar"
    );
    const key = guitar?.key ?? "";

    expect(team.get(key)?.name).toBe("Avery Woods");
    expect(
      choices.get(key)?.find(({ id }) => id === suggested.get(key))?.fullName
    ).toBe("Kendall Cole");
  });
});
