import {
  readBlockedTimesByPerson,
  sharedBlockedTimesSpan,
} from "@pcobooster/client/blocked-times";
import type { BlockedTimesByPerson } from "@pcobooster/client/blocked-times";
import { makeProductClient } from "@pcobooster/client/product-client";
import { createQuietReads } from "@pcobooster/client/quiet-reads";
import { createRequestScheduler } from "@pcobooster/client/request-scheduler";
import { QueryClient } from "@tanstack/query-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const JAN_10 = {
  from: "2027-01-09T17:00:00.000Z",
  to: "2027-01-11T18:00:00.000Z",
};
const JAN_17 = {
  from: "2027-01-16T17:00:00.000Z",
  to: "2027-01-18T18:00:00.000Z",
};

/** People "p1" to "p<count>". */
const people = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => `p${from + index}`);

/** An API where everyone is away on January 10, which records who it was asked about. */
const startApp = (answers: (call: number) => boolean = () => true) => {
  const asked: string[][] = [];
  const client = makeProductClient({
    url: "https://api.invalid",
    client: "web",
    fetch: async (input, init) => {
      const url = new URL(new Request(input, init).url);
      const personIds = url.searchParams.getAll("personIds");
      asked.push(personIds);
      return await Promise.resolve(
        answers(asked.length)
          ? Response.json({
              people: personIds.map((personId) => ({
                personId,
                blocked: [
                  {
                    startsAt: "2027-01-10T08:00:00.000Z",
                    endsAt: "2027-01-11T07:59:59.000Z",
                    timeZone: "America/Los_Angeles",
                  },
                ],
              })),
              deferredPersonIds: [],
            })
          : new Response("Unavailable", { status: 503 })
      );
    },
  });
  const queryClient = new QueryClient();
  const { inQuietTurn } = createQuietReads(
    createRequestScheduler({ quietMs: 0 })
  );
  const read = async (
    personIds: readonly string[],
    window: { from: string; to: string },
    onProgress?: (known: BlockedTimesByPerson) => void
  ) =>
    await readBlockedTimesByPerson(
      {
        queryClient,
        client,
        inQuietTurn,
        queryKey: ({ from, to }, personId) => ["blockouts", from, to, personId],
      },
      personIds,
      window,
      { signal: new AbortController().signal, onProgress }
    );
  return { asked, queryClient, read };
};

describe(sharedBlockedTimesSpan, () => {
  const now = Date.parse("2027-01-05T20:00:00Z");

  it("is the same year for every upcoming plan", () => {
    const year = {
      from: "2026-12-22T00:00:00.000Z",
      to: "2028-01-06T00:00:00.000Z",
    };

    expect(sharedBlockedTimesSpan(JAN_10, now)).toStrictEqual(year);
    expect(sharedBlockedTimesSpan(JAN_17, now)).toStrictEqual(year);
  });

  it("leaves a window that reaches past that year as it is", () => {
    const lastYear = {
      from: "2025-12-24T00:00:00.000Z",
      to: "2025-12-26T00:00:00.000Z",
    };

    expect(sharedBlockedTimesSpan(lastYear, now)).toStrictEqual(lastYear);
  });
});

describe(readBlockedTimesByPerson, () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["Date"],
      now: new Date("2027-01-05T20:00:00Z"),
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("asks about each person once, whichever plan or screen needs them", async () => {
    const { asked, read } = startApp();
    await read(people(1, 20), JAN_10);
    const nextWeek = await read(people(15, 24), JAN_17);

    expect(asked).toStrictEqual([
      people(1, 16),
      people(17, 20),
      people(21, 24),
    ]);
    expect(nextWeek.get("p15")).toStrictEqual([
      {
        startsAt: new Date("2027-01-10T08:00:00.000Z"),
        endsAt: new Date("2027-01-11T07:59:59.000Z"),
        timeZone: "America/Los_Angeles",
      },
    ]);
  });

  it("doesn't ask twice about people two teams share when both read at once", async () => {
    const { asked, read } = startApp();
    const [band, vocals] = await Promise.all([
      read(["ana", "ben"], JAN_10),
      read(["ben", "cam"], JAN_10),
    ]);

    expect(asked).toStrictEqual([["ana", "ben"], ["cam"]]);
    expect([...band.keys()]).toStrictEqual(["ana", "ben"]);
    expect([...vocals.keys()]).toStrictEqual(["ben", "cam"]);
  });

  it("says who has been checked so far, in the order given", async () => {
    const { read } = startApp();
    const checked: number[] = [];
    await read(people(1, 40), JAN_10, (known) => {
      checked.push(known.size);
    });

    expect(checked).toStrictEqual([16, 32, 40]);
  });

  it("goes on where it stopped after a failure", async () => {
    const { asked, read } = startApp((call) => call !== 2);
    await expect(read(people(1, 20), JAN_10)).rejects.toThrow(/.+/u);
    const known = await read(people(1, 20), JAN_10);

    expect(known.size).toBe(20);
    expect(asked.map((batch) => batch.length)).toStrictEqual([16, 4, 4]);
  });

  it("asks again after half an hour, or once a blockout was changed", async () => {
    const { asked, queryClient, read } = startApp();
    await read(["ana"], JAN_10);
    vi.setSystemTime(new Date("2027-01-05T20:29:00Z"));
    await read(["ana"], JAN_10);
    expect(asked).toHaveLength(1);

    await queryClient.invalidateQueries({ queryKey: ["blockouts"] });
    await read(["ana"], JAN_10);
    expect(asked).toHaveLength(2);

    vi.setSystemTime(new Date("2027-01-05T21:00:00Z"));
    await read(["ana"], JAN_10);
    expect(asked).toHaveLength(3);
  });
});
