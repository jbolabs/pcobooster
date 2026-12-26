import { describe, expect, it } from "vitest";

import { readAddresses } from "./read-addresses";

const NOW = new Date("2026-12-26T12:00:00Z");

type Rows = readonly { readonly type: string; readonly id: string }[];

/** A church with one busy service type; `redirected` addresses answer 302. */
const church = (redirected: RegExp) => {
  const sent: string[] = [];
  const collections = new Map<string, Rows>(
    Object.entries({
      "/services/v2/service_types": [
        { type: "ServiceType", id: "10" },
        { type: "ServiceType", id: "11" },
      ],
      "/services/v2/service_types/10/team_positions": [
        { type: "TeamPosition", id: "15" },
      ],
      "/services/v2/service_types/11/plans": [{ type: "Plan", id: "20" }],
      "/services/v2/service_types/11/plans/20/items": [
        { type: "Item", id: "30" },
      ],
    })
  );
  const records = new Map<string, Rows>(
    Object.entries({
      "/services/v2/me": [{ type: "Person", id: "1" }],
      "/services/v2/service_types/11/plans/20": [
        { type: "Plan", id: "20" },
        { type: "Series", id: "25" },
      ],
      "/services/v2/service_types/11/plans/20/items/30": [
        { type: "Item", id: "30" },
        { type: "Song", id: "40" },
        { type: "Arrangement", id: "41" },
        { type: "Key", id: "42" },
      ],
    })
  );
  const fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const request = new Request(input, init);
    const { pathname, search } = new URL(request.url);
    sent.push(`${request.method} ${pathname}${search}`);
    if (redirected.test(pathname)) {
      return await Promise.resolve(new Response(null, { status: 302 }));
    }
    const [data, ...included] = records.get(pathname) ?? [];
    return await Promise.resolve(
      Response.json(
        data === undefined
          ? { data: collections.get(pathname) ?? [] }
          : { data, included }
      )
    );
  };
  return { fetch, sent };
};

describe("reading every address", () => {
  it("names the ones Planning Center redirects, and the ones it had no record for", async () => {
    const { fetch, sent } = church(/\/plan_times$/u);
    const readings = await readAddresses("Basic test", fetch, NOW);
    expect(
      readings.filter(({ result }) => result.kind !== "answered")
    ).toStrictEqual([
      {
        address:
          "/services/v2/service_types/{service_type}/plans/{plan}/all_attachments/{attachment}",
        result: { kind: "skipped", missing: "attachment" },
      },
      {
        address:
          "/services/v2/service_types/{service_type}/plans/{plan}/plan_times",
        result: { kind: "refused", status: 302 },
      },
      {
        address: "/services/v2/teams/{team}/person_team_position_assignments",
        result: { kind: "skipped", missing: "team" },
      },
      {
        address: "/services/v2/teams/{team}/team_positions",
        result: { kind: "skipped", missing: "team" },
      },
      {
        address:
          "/services/v2/people/{person}/available_signups/{available_signup}/signup_sheets",
        result: { kind: "skipped", missing: "available_signup" },
      },
      {
        address:
          "/services/v2/people/{person}/blockouts/{blockout}/blockout_dates",
        result: { kind: "skipped", missing: "blockout" },
      },
    ]);
    // A service type without plans gives way to one that has them.
    expect(sent.filter((line) => line.includes("/plans?"))).toStrictEqual([
      "GET /services/v2/service_types/10/plans?per_page=5&include=plan_times&order=sort_date&filter=after&after=2026-10-27",
      "GET /services/v2/service_types/10/plans?per_page=5&include=plan_times&order=sort_date&filter=before&before=2026-12-26",
      "GET /services/v2/service_types/11/plans?per_page=5&include=plan_times&order=sort_date&filter=after&after=2026-10-27",
      "GET /services/v2/service_types/11/plans?per_page=5&include=plan_times&order=sort_date&filter=before&before=2026-12-26",
    ]);
    expect(sent.at(-1)).toBe(
      "GET /services/v2/songs/40/arrangements/41/keys/42/attachments?per_page=5"
    );
  });

  it("only ever reads", async () => {
    const { fetch, sent } = church(/^$/u);
    await readAddresses("Basic test", fetch, NOW);
    expect(new Set(sent.map((line) => line.split(" ")[0]))).toStrictEqual(
      new Set(["GET"])
    );
  });
});
