import { makeProductClient } from "@pcobooster/client/product-client";
import {
  lookAtTimes,
  removedTimeNotes,
  seenTimesOf,
  timeChangeNote,
} from "@pcobooster/planning-center-models/seen-times";
import type { PlanTime } from "@pcobooster/planning-center-models/types";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import { makeFixtureFetch } from "../../harness/fixture-transport";
import { planReads } from "./reads";
import { rememberTimes, seenTimesQuery } from "./seen-times";
import { PlanWriter } from "./writes";

const ids = { serviceTypeId: "1101", planId: "881261004" };
const TODAY = "2026-10-01";
const LAUNCH = new Date("2026-10-01T17:00:00Z");
const AFTER_THE_OTHER_LEADER = new Date("2026-10-01T17:01:00Z");
const NINE_AM = "8812610042";
const CHURCH_TIME = "America/Los_Angeles";

describe("a plan whose times two leaders are changing", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("names what the other leader moved and nothing the person changed", async () => {
    vi.useFakeTimers({ now: LAUNCH, toFake: ["Date"] });
    const scope = "seen-test";
    const cache = new QueryClient();
    const client = makeProductClient({
      url: "https://fixture.invalid",
      client: "expo",
      credentials: "omit",
      fetch: makeFixtureFetch({ latencyMs: 0, planEditAfterMs: 30_000 }),
    });
    const timesQuery = planReads.times({ client, scope }, ids);
    const shown = await cache.query(timesQuery);
    rememberTimes(cache, scope, ids.planId, (known) =>
      lookAtTimes(known, shown, TODAY)
    );
    const writer = new PlanWriter(
      client,
      cache,
      scope,
      ids,
      (error) => {
        throw error;
      },
      () => {}
    ).content;

    await writer.deleteTime(NINE_AM);
    await writer.createTime({
      name: "Prayer",
      timeType: "other",
      startsAt: "2026-10-04T15:00:00.000Z",
      endsAt: "2026-10-04T15:30:00.000Z",
    });
    vi.setSystemTime(AFTER_THE_OTHER_LEADER);
    const times: PlanTime[] = await cache.query({
      ...timesQuery,
      staleTime: 0,
    });

    const known = cache.getQueryData(seenTimesQuery(scope).queryKey) ?? [];
    const seen = lookAtTimes(seenTimesOf(known, ids.planId), times, TODAY);
    expect({
      times: times.map(({ id, name }) => [
        name,
        timeChangeNote(seen[id], CHURCH_TIME),
      ]),
      removed: removedTimeNotes(seen, CHURCH_TIME),
    }).toStrictEqual({
      times: [
        ["Rehearsal", "Moved from 7:00 PM"],
        ["Late Gathering", "Moved from 11:00 AM"],
        ["Prayer", null],
      ],
      removed: [],
    });
  });
});
