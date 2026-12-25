import { makeProductClient } from "@pcobooster/client/product-client";
import {
  itemChangeNote,
  removedSongs,
  removedSongsNote,
  seenSongsOf,
  seeSongs,
} from "@pcobooster/planning-center-models/seen-songs";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import { makeFixtureFetch } from "../../harness/fixture-transport";
import { planReads } from "./reads";
import { rememberSongs, seenSongsQuery } from "./seen-songs";
import { PlanWriter } from "./writes";

const ids = { serviceTypeId: "1101", planId: "881261004" };
const TODAY = "2026-10-01";
const LAUNCH = new Date("2026-10-01T17:00:00Z");
const AFTER_THE_OTHER_LEADER = new Date("2026-10-01T17:01:00Z");
const HERE_WITH_US = "88126100411";

describe("a plan two leaders are changing", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("names the other leader’s changes and none of the person’s own", async () => {
    vi.useFakeTimers({ now: LAUNCH, toFake: ["Date"] });
    const scope = "seen-test";
    const cache = new QueryClient();
    const client = makeProductClient({
      url: "https://fixture.invalid",
      client: "expo",
      credentials: "omit",
      fetch: makeFixtureFetch({ latencyMs: 0, planEditAfterMs: 30_000 }),
    });
    const itemsQuery = planReads.items({ client, scope }, ids);
    rememberSongs(
      cache,
      scope,
      [{ planId: ids.planId, items: await cache.query(itemsQuery) }],
      TODAY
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

    await writer.deleteItem(HERE_WITH_US);
    vi.setSystemTime(AFTER_THE_OTHER_LEADER);
    const items = await cache.query({ ...itemsQuery, staleTime: 0 });

    const known = cache.getQueryData(seenSongsQuery(scope).queryKey) ?? [];
    const seen = seeSongs(seenSongsOf(known, ids.planId), items, TODAY);
    expect({
      marks: items.flatMap((item) => {
        const note = itemChangeNote(item, seen);
        return note === null ? [] : [`${item.title}: ${note}`];
      }),
      removed: removedSongsNote(removedSongs(seen)),
    }).toStrictEqual({
      marks: ["Morning Light: Now in A, was G", "Lanterns: Added"],
      removed: "Steady Ground was removed",
    });
  });
});
