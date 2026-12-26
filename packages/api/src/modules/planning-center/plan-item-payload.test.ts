import {
  buildPlanItemAttributes,
  resolvePlanItemSongDefaults,
} from "@pcobooster/api/modules/planning-center/plan-item-payload";
import type {
  LoadSongOptions,
  PlanItemPayloadInput,
} from "@pcobooster/api/modules/planning-center/plan-item-payload";
import { Effect } from "effect";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getSongOptionsMock = vi.fn<LoadSongOptions>();

describe("plan item payload helpers", () => {
  beforeEach(() => {
    getSongOptionsMock.mockReset();
  });

  it("backfills song defaults and builds a trimmed payload", async () => {
    getSongOptionsMock.mockReturnValue(
      Effect.succeed({
        song: {
          id: "song-1",
          title: "Build My Life",
          author: "Pat Barrett",
          themes: "Worship",
          hidden: false,
          lastScheduledAt: null,
        },
        arrangements: [],
        layouts: [],
        currentLayout: null,
        suggestedArrangementId: "arr-1",
        suggestedKeyId: "key-1",
        suggestedLayoutId: "layout-1",
        layoutMode: "existing-only",
      })
    );

    const resolved = await Effect.runPromise(
      resolvePlanItemSongDefaults(
        {
          serviceTypeId: "service-1",
          songId: "song-1",
          title: "  ",
          description: "  Spoken intro  ",
          htmlDetails: "  <p>Notes</p>  ",
          itemType: "item",
        },
        getSongOptionsMock
      )
    );

    expect(resolved.title).toBe("Build My Life");
    expect(resolved.arrangementId).toBe("arr-1");
    expect(resolved.keyId).toBe("key-1");
    expect(resolved.selectedLayoutId).toBe("layout-1");

    expect(
      buildPlanItemAttributes(resolved, {
        defaultServicePosition: "during",
      })
    ).toStrictEqual({
      title: "Build My Life",
      service_position: "during",
      description: "Spoken intro",
      html_details: "<p>Notes</p>",
      song_id: "song-1",
      arrangement_id: "arr-1",
      key_id: "key-1",
      selected_layout_id: "layout-1",
    });
  });

  it("fills the suggested key only for the suggested arrangement, and keeps a chosen no-key", async () => {
    getSongOptionsMock.mockReturnValue(
      Effect.succeed({
        song: {
          id: "song-1",
          title: "Build My Life",
          author: "Pat Barrett",
          themes: "Worship",
          hidden: false,
          lastScheduledAt: null,
        },
        arrangements: [],
        layouts: [],
        currentLayout: null,
        suggestedArrangementId: "arr-1",
        suggestedKeyId: "key-1",
        suggestedLayoutId: null,
        layoutMode: "existing-only",
      })
    );
    const resolve = async (
      choice: Pick<PlanItemPayloadInput, "arrangementId" | "keyId">
    ) => {
      const resolved = await Effect.runPromise(
        resolvePlanItemSongDefaults(
          { serviceTypeId: "service-1", songId: "song-1", ...choice },
          getSongOptionsMock
        )
      );
      return resolved.keyId;
    };
    await expect(
      Promise.all([
        resolve({}),
        resolve({ arrangementId: "arr-1" }),
        resolve({ arrangementId: "arr-2" }),
        resolve({ arrangementId: "arr-2", keyId: null }),
        resolve({ arrangementId: null, keyId: null }),
      ])
    ).resolves.toStrictEqual([
      "key-1",
      "key-1",
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("gives a new song its arrangement's length unless one was chosen", async () => {
    const options = {
      song: {
        id: "song-1",
        title: "Build My Life",
        author: "Pat Barrett",
        themes: "Worship",
        hidden: false,
        lastScheduledAt: null,
      },
      arrangements: [
        {
          id: "arr-1",
          name: "Default",
          sequence: [],
          length: 312,
          bpm: null,
          meter: null,
          archived: false,
          keys: [],
        },
      ],
      layouts: [],
      currentLayout: null,
      suggestedArrangementId: "arr-1",
      suggestedKeyId: "key-1",
      suggestedLayoutId: null,
      layoutMode: "existing-only" as const,
    };
    getSongOptionsMock.mockReturnValue(Effect.succeed(options));

    const defaulted = await Effect.runPromise(
      resolvePlanItemSongDefaults(
        { serviceTypeId: "service-1", songId: "song-1" },
        getSongOptionsMock
      )
    );
    const chosen = await Effect.runPromise(
      resolvePlanItemSongDefaults(
        { serviceTypeId: "service-1", songId: "song-1", length: null },
        getSongOptionsMock
      )
    );

    expect(defaulted).toHaveLength(312);
    expect(chosen.length).toBeNull();
  });

  it("does not fetch song defaults when the client already supplied them", async () => {
    const resolved = await Effect.runPromise(
      resolvePlanItemSongDefaults(
        {
          serviceTypeId: "service-1",
          songId: "song-1",
          title: "Build My Life",
          arrangementId: "arr-1",
          keyId: "key-1",
          selectedLayoutId: "layout-1",
        },
        getSongOptionsMock
      )
    );

    expect(getSongOptionsMock).not.toHaveBeenCalled();
    expect(resolved).toMatchObject({
      title: "Build My Life",
      arrangementId: "arr-1",
      keyId: "key-1",
      selectedLayoutId: "layout-1",
    });
  });

  it("takes a song's own order off when it is empty, and leaves it alone when unsent", () => {
    expect([
      buildPlanItemAttributes({
        serviceTypeId: "service-1",
        songId: "song-1",
        customArrangementSequence: [],
      }),
      buildPlanItemAttributes({ serviceTypeId: "service-1", songId: "song-1" }),
    ]).toStrictEqual([
      { song_id: "song-1", custom_arrangement_sequence: [] },
      { song_id: "song-1" },
    ]);
  });

  it("encodes header items explicitly and generic items implicitly", () => {
    expect(
      buildPlanItemAttributes({
        serviceTypeId: "service-1",
        title: "Welcome",
        itemType: "header",
      })
    ).toMatchObject({
      title: "Welcome",
      item_type: "header",
    });

    expect(
      buildPlanItemAttributes({
        serviceTypeId: "service-1",
        title: "Announcement",
        itemType: "item",
      })
    ).toStrictEqual({
      title: "Announcement",
    });
  });
});
