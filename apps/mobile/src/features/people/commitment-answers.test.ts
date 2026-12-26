import { makeProductClient } from "@pcobooster/client/product-client";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import { makeControlledFixture } from "../../harness/testing/controlled-fixture";
import { HeldWrite } from "../plan/held-write";
import { commitmentAnswers, withAnswers } from "./commitment-answers";
import type { CommitmentChange } from "./commitment-answers";
import { peopleReads } from "./reads";

const PERSON = "4100104";
const OCTOBER_4 = {
  plan: { serviceTypeId: "1101", planId: "881261004" },
  personId: PERSON,
  planPersonId: "pp-881261004-4100104-acoustic-guitar",
};

const setup = async ({ failing = false } = {}) => {
  const { fetch: fixtureFetch } = makeControlledFixture();
  const writes: string[] = [];
  const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
    const request = new Request(input, init);
    if (request.url.includes("/plan-people/")) {
      writes.push(`${request.method} ${await request.clone().text()}`);
      if (failing) {
        throw new TypeError("Network request failed");
      }
    }
    return await fixtureFetch(request);
  });
  const read = {
    client: makeProductClient({
      url: "https://fixtures.invalid",
      client: "expo",
      credentials: "omit",
      fetch,
    }),
    scope: "user:1:org:a",
  };
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const query = peopleReads.person(read, PERSON, null);
  await cache.query(query);
  const answers = commitmentAnswers(cache);
  /** The rows on their page: "4 service C". */
  const rows = () =>
    withAnswers(
      cache.getQueryData(query.queryKey)?.person.monthDays ?? [],
      answers.snapshot()
    ).map(({ day, kind, status }) => `${day} ${kind} ${status}`);
  return {
    writes,
    rows,
    change: async (change: CommitmentChange, held?: HeldWrite) => {
      await answers.change(read, OCTOBER_4, change, held);
    },
  };
};

const BEFORE = [
  "1 rehearsal C",
  "4 service C",
  "8 rehearsal C",
  "11 service C",
  "29 rehearsal U",
];
const WITHOUT_OCTOBER_4 = ["8 rehearsal C", "11 service C", "29 rehearsal U"];

describe("answers changed on a person's page", () => {
  it("changes the service and its rehearsal at once and keeps it once saved", async () => {
    const page = await setup();

    const saving = page.change("U");
    const atOnce = page.rows();
    await saving;

    const pending = [
      "1 rehearsal U",
      "4 service U",
      "8 rehearsal C",
      "11 service C",
      "29 rehearsal U",
    ];
    expect({ atOnce, saved: page.rows() }).toStrictEqual({
      atOnce: pending,
      saved: pending,
    });
    expect(page.writes).toHaveLength(1);
  });

  it("holds a decline until its undo ends, and sends nothing when undone", async () => {
    const page = await setup();

    const undone = new HeldWrite();
    const first = page.change("D", undone);
    const declined = page.rows();
    undone.undo();
    await first;
    const afterUndo = { rows: page.rows(), writes: page.writes.length };

    const sent = new HeldWrite();
    const second = page.change("remove", sent);
    sent.send();
    await second;

    expect({ declined, afterUndo, removed: page.rows() }).toStrictEqual({
      declined: WITHOUT_OCTOBER_4,
      afterUndo: { rows: BEFORE, writes: 0 },
      removed: WITHOUT_OCTOBER_4,
    });
    expect(page.writes).toHaveLength(1);
  });

  it("shows the earlier answer again when a later one is undone", async () => {
    const page = await setup();

    const confirming = page.change("U");
    const held = new HeldWrite();
    const declining = page.change("D", held);
    held.undo();
    await Promise.all([confirming, declining]);

    expect(page.rows()).toContain("4 service U");
  });

  it("puts the saved answer back when the change fails", async () => {
    const page = await setup({ failing: true });

    await expect(page.change("U")).rejects.toThrow("Couldn’t reach pcobooster");

    expect(page.rows()).toStrictEqual(BEFORE);
  });
});
