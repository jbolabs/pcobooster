import { readPeoplePastPlans } from "@pcobooster/client/people-past-plans";
import { makeProductClient } from "@pcobooster/client/product-client";
import { QueryClient } from "@tanstack/query-core";
import { describe, expect, it } from "vitest";

/** Planning Center's budget runs out after two people, so the rest are left for another call. */
const PEOPLE_PER_CALL = 2;

const makeReads = (asked: string[][]) => {
  const queryClient = new QueryClient();
  return {
    queryClient,
    client: makeProductClient({
      url: "https://church.invalid",
      client: "web",
      fetch: async (input, init) => {
        const ids = new URL(new Request(input, init).url).searchParams.getAll(
          "personIds"
        );
        asked.push(ids);
        return await Promise.resolve(
          Response.json({
            people: ids.slice(0, PEOPLE_PER_CALL).map((personId) => ({
              personId,
              entries: [
                {
                  planId: `plan-of-${personId}`,
                  teamName: "Band",
                  positionName: "Keys",
                  status: "confirmed",
                },
              ],
            })),
            deferredPersonIds: ids.slice(PEOPLE_PER_CALL),
          })
        );
      },
    }),
    personKey: (personId: string) => ["person", personId],
    batchKey: (personIds: readonly string[]) => ["batch", ...personIds],
    read: queryClient.query.bind(queryClient),
  };
};

describe(readPeoplePastPlans, () => {
  it("follows up on the people an answer left out, and never asks about someone twice", async () => {
    const asked: string[][] = [];
    const reads = makeReads(asked);
    await readPeoplePastPlans(["avery", "blake"], reads);
    const plans = await readPeoplePastPlans(
      ["avery", "blake", "casey", "devon", "ellis"],
      reads
    );

    expect(
      [...plans].map(([personId, entries]) => [
        personId,
        entries.map(({ planId }) => planId),
      ])
    ).toStrictEqual([
      ["avery", ["plan-of-avery"]],
      ["blake", ["plan-of-blake"]],
      ["casey", ["plan-of-casey"]],
      ["devon", ["plan-of-devon"]],
      ["ellis", ["plan-of-ellis"]],
    ]);
    expect(asked).toStrictEqual([
      ["avery", "blake"],
      ["casey", "devon", "ellis"],
      ["ellis"],
    ]);
  });
});
