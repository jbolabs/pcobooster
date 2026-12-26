import {
  addArrangementKey,
  CHORD_CHART_PDF_MAX_BYTES,
  buildChordChartAttributes,
  commitChordChartUpdate,
  bytesToBase64,
  createChordChartSong,
  nameArrangementKey,
  getChordChartPdf,
  getChordChartSong,
  prepareChordChartUpdate,
  updateArrangementDetails,
  updateSongDetails,
} from "@pcobooster/api/modules/planning-center/chord-charts";
import type { ChordChartSongsService } from "@pcobooster/api/modules/planning-center/chord-charts";
import { PlanningCenterApiError } from "@pcobooster/api/planning-center/api-error";
import { NotFound } from "@pcobooster/contracts/faults/not-found";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect, Exit, Fiber } from "effect";
import { describe, expect, it, vi } from "vitest";

const arrangement = (attributes: PCResource["attributes"]): PCResource => ({
  id: "arr-1",
  type: "Arrangement",
  attributes: {
    name: "Default",
    chord_chart: "VERSE\n[G]Amazing grace",
    chord_chart_key: "G",
    chord_chart_font_size: 14,
    chord_chart_columns: 2,
    chord_chart_chord_color: 1,
    chord_chart_font: "Helvetica",
    print_page_size: "Letter",
    print_orientation: "Portrait",
    print_margin: "0.5in",
    bpm: 72,
    meter: "4/4",
    length: 253,
    notes: "Capo 2 for acoustic.\n",
    sequence: ["Verse 1", "Chorus 1"],
    sequence_short: ["V1", "C"],
    lyrics: "Amazing grace",
    updated_at: "2026-09-01T12:00:00Z",
    ...attributes,
  },
});

const key: PCResource = {
  id: "key-1",
  type: "Key",
  attributes: { name: "Default", starting_key: "G", ending_key: "G" },
  relationships: {
    arrangement: { data: { type: "Arrangement", id: "arr-1" } },
  },
};

const createSongs = () => {
  const songs = {
    getSong: vi.fn<ChordChartSongsService["getSong"]>(() =>
      Effect.succeed({
        id: "song-1",
        type: "Song",
        attributes: {
          title: "Amazing Grace",
          author: "John Newton",
          copyright: "Public Domain",
          ccli_number: 22_025,
          notes: "  ",
        },
      })
    ),
    getSongArrangementsForEditing: vi.fn<
      ChordChartSongsService["getSongArrangementsForEditing"]
    >(() => Effect.succeed({ data: [arrangement({})], included: [key] })),
    getArrangement: vi.fn<ChordChartSongsService["getArrangement"]>(() =>
      Effect.succeed({ data: arrangement({}), included: [key] })
    ),
    updateArrangement: vi.fn<ChordChartSongsService["updateArrangement"]>(
      (_songId, _arrangementId, attributes) =>
        Effect.succeed({
          data: arrangement({
            ...attributes,
            updated_at: "2026-09-02T12:00:00Z",
          }),
          included: [key],
        })
    ),
    createArrangement: vi.fn<ChordChartSongsService["createArrangement"]>(
      (_songId, attributes) =>
        Effect.succeed({ data: arrangement(attributes), included: [] })
    ),
    createKey: vi.fn<ChordChartSongsService["createKey"]>(
      (_songId, _arrangementId, attributes) =>
        Effect.succeed({ id: "key-2", type: "Key", attributes })
    ),
    updateKey: vi.fn<ChordChartSongsService["updateKey"]>(
      (_songId, _arrangementId, keyId, attributes) =>
        Effect.succeed({
          id: keyId,
          type: "Key",
          attributes: { starting_key: "A", ending_key: "A", ...attributes },
        })
    ),
    createSong: vi.fn<ChordChartSongsService["createSong"]>((attributes) =>
      Effect.succeed({ id: "song-2", type: "Song", attributes })
    ),
    openChartAttachment: vi.fn<ChordChartSongsService["openChartAttachment"]>(
      () => Effect.succeed("https://files.example/chart.pdf")
    ),
  } satisfies ChordChartSongsService;
  return songs;
};

describe(getChordChartSong, () => {
  it("reads the song with each arrangement's chart, keys, and print settings", async () => {
    const result = await Effect.runPromise(
      getChordChartSong("song-1", createSongs())
    );
    expect(result).toStrictEqual({
      song: {
        id: "song-1",
        title: "Amazing Grace",
        author: "John Newton",
        ccliNumber: 22_025,
        copyright: "Public Domain",
        notes: null,
      },
      arrangements: [
        {
          id: "arr-1",
          name: "Default",
          archived: false,
          chordChart: "VERSE\n[G]Amazing grace",
          chordChartKey: "G",
          lyrics: "Amazing grace",
          keys: [
            { id: "key-1", name: "Default", startingKey: "G", endingKey: "G" },
          ],
          layout: {
            font: "Helvetica",
            fontSize: 14,
            columns: 2,
            chordColor: 1,
            pageSize: "Letter",
            orientation: "Portrait",
            margin: "0.5in",
          },
          updatedAt: "2026-09-01T12:00:00Z",
          length: 253,
          bpm: 72,
          meter: "4/4",
          sequence: ["Verse 1", "Chorus 1"],
          notes: "Capo 2 for acoustic.",
        },
      ],
    });
  });

  it("reads unset tempo, length, meter, sequence, and notes as absent", async () => {
    const songs = createSongs();
    songs.getSong.mockReturnValue(
      Effect.succeed({
        id: "song-1",
        type: "Song",
        attributes: { title: "Untitled", ccli_number: 0, copyright: "" },
      })
    );
    songs.getSongArrangementsForEditing.mockReturnValue(
      Effect.succeed({
        data: [
          arrangement({
            bpm: 0,
            length: null,
            meter: " ",
            sequence: ["", "  ", "Bridge"],
            notes: null,
          }),
        ],
        included: [],
      })
    );
    const { song, arrangements } = await Effect.runPromise(
      getChordChartSong("song-1", songs)
    );
    expect([
      song.ccliNumber,
      song.copyright,
      arrangements.map(({ bpm, length, meter, sequence, notes }) => ({
        bpm,
        length,
        meter,
        sequence,
        notes,
      })),
    ]).toStrictEqual([
      null,
      null,
      [
        {
          bpm: null,
          length: null,
          meter: null,
          sequence: ["Bridge"],
          notes: null,
        },
      ],
    ]);
  });

  it("reads print settings the editor does not offer as unset", async () => {
    const songs = createSongs();
    songs.getSongArrangementsForEditing.mockReturnValue(
      Effect.succeed({
        data: [
          arrangement({
            chord_chart_font_size: 17,
            chord_chart_columns: 3,
            chord_chart_chord_color: 9,
            print_page_size: "Tabloid",
            chord_chart: null,
            chord_chart_key: "",
          }),
        ],
        included: [],
      })
    );
    const read = await Effect.runPromise(getChordChartSong("song-1", songs));
    const [result] = read.arrangements;
    expect(result?.layout).toStrictEqual({
      font: "Helvetica",
      fontSize: null,
      columns: null,
      chordColor: null,
      pageSize: null,
      orientation: "Portrait",
      margin: "0.5in",
    });
    expect(result?.chordChart).toBe("");
    expect(result?.chordChartKey).toBeNull();
  });
});

describe(buildChordChartAttributes, () => {
  it("writes the chart, key, and only the print settings sent; null resets one", () => {
    expect(
      buildChordChartAttributes({
        chordChart: "VERSE",
        chordChartKey: null,
        layout: { fontSize: 16, columns: null },
      })
    ).toStrictEqual({
      chord_chart: "VERSE",
      chord_chart_key: null,
      chord_chart_font_size: 16,
      chord_chart_columns: null,
    });
  });
});

describe(prepareChordChartUpdate, () => {
  const input = {
    songId: "song-1",
    arrangementId: "arr-1",
    chordChart: "CHORUS\n[C]New",
    chordChartKey: "C",
    layout: { columns: 1 },
  };

  it("saves over the version the edit started from", async () => {
    const songs = createSongs();
    const prepared = await Effect.runPromise(
      prepareChordChartUpdate(
        { ...input, baseUpdatedAt: "2026-09-01T12:00:00Z" },
        songs
      )
    );
    const saved = await Effect.runPromise(
      commitChordChartUpdate(prepared, songs)
    );
    expect(songs.updateArrangement).toHaveBeenCalledWith("song-1", "arr-1", {
      chord_chart: "CHORUS\n[C]New",
      chord_chart_key: "C",
      chord_chart_columns: 1,
    });
    expect(saved.chordChart).toBe("CHORUS\n[C]New");
    expect(saved.updatedAt).toBe("2026-09-02T12:00:00Z");
  });

  it("refuses to overwrite a chart saved in Planning Center since", async () => {
    const songs = createSongs();
    const exit = await Effect.runPromiseExit(
      prepareChordChartUpdate(
        { ...input, baseUpdatedAt: "2026-08-01T00:00:00Z" },
        songs
      )
    );
    expect(Exit.isFailure(exit)).toBeTruthy();
    expect(JSON.stringify(exit)).toContain("arrangement-updated");
    expect(songs.updateArrangement).not.toHaveBeenCalled();
  });

  it("refuses an edit that names no version when Planning Center reports one", async () => {
    const songs = createSongs();
    const exit = await Effect.runPromiseExit(
      prepareChordChartUpdate({ ...input, baseUpdatedAt: null }, songs)
    );
    expect(Exit.isFailure(exit)).toBeTruthy();
    expect(JSON.stringify(exit)).toContain("arrangement-updated");
    expect(songs.updateArrangement).not.toHaveBeenCalled();
  });

  it("saves when Planning Center reports no version to compare", async () => {
    const songs = createSongs();
    songs.getArrangement.mockReturnValue(
      Effect.succeed({ data: arrangement({ updated_at: null }), included: [] })
    );
    const prepared = await Effect.runPromise(
      prepareChordChartUpdate({ ...input, baseUpdatedAt: null }, songs)
    );
    expect(prepared.attributes).toStrictEqual({
      chord_chart: "CHORUS\n[C]New",
      chord_chart_key: "C",
      chord_chart_columns: 1,
    });
  });
});

const target = { songId: "song-1", arrangementId: "arr-1" };

describe(updateArrangementDetails, () => {
  it("changes only the numbers sent and answers with the arrangement as saved", async () => {
    const songs = createSongs();

    const saved = await Effect.runPromise(
      updateArrangementDetails({ ...target, bpm: 68.5 }, songs)
    );

    expect(saved).toMatchObject({ bpm: 68.5, meter: "4/4", length: 253 });
    expect(songs.updateArrangement).toHaveBeenCalledWith("song-1", "arr-1", {
      bpm: 68.5,
    });
  });

  it("puts the sections in a new order, or clears it", async () => {
    const songs = createSongs();
    const ordered = await Effect.runPromise(
      updateArrangementDetails(
        { ...target, sequence: ["Intro", "Verse 1", "Chorus"] },
        songs
      )
    );
    const cleared = await Effect.runPromise(
      updateArrangementDetails({ ...target, sequence: [] }, songs)
    );

    expect([ordered.sequence, cleared.sequence]).toStrictEqual([
      ["Intro", "Verse 1", "Chorus"],
      [],
    ]);
  });

  it("reads a length of 0 as cleared", async () => {
    const saved = await Effect.runPromise(
      updateArrangementDetails(
        { ...target, meter: "6/8", length: 0 },
        createSongs()
      )
    );

    expect(saved).toMatchObject({ bpm: 72, meter: "6/8", length: null });
  });
});

describe(updateSongDetails, () => {
  it("changes only the credits sent and answers with the song as saved", async () => {
    const written: unknown[] = [];
    const saved = await Effect.runPromise(
      updateSongDetails(
        { songId: "song-1", author: "", copyright: "2026 Example" },
        {
          updateSong: (id, attributes) => {
            written.push(id, attributes);
            return Effect.succeed({
              id,
              type: "Song",
              attributes: {
                title: "Still Waters",
                author: null,
                copyright: attributes.copyright,
                ccli_number: 7,
              },
            });
          },
        }
      )
    );

    expect(saved).toStrictEqual({
      id: "song-1",
      title: "Still Waters",
      author: "",
      ccliNumber: 7,
      copyright: "2026 Example",
      notes: null,
    });
    expect(written).toStrictEqual([
      "song-1",
      { author: "", copyright: "2026 Example" },
    ]);
  });
});

describe(nameArrangementKey, () => {
  it.each([
    { name: "Jordan’s key", shown: "Jordan’s key" },
    { name: "", shown: "A" },
  ])("answers with the key named “$shown”", async ({ name, shown }) => {
    const named = await Effect.runPromise(
      nameArrangementKey({ ...target, keyId: "key-7", name }, createSongs())
    );

    expect(named).toStrictEqual({
      id: "key-7",
      name: shown,
      startingKey: "A",
      endingKey: "A",
    });
  });
});

describe(addArrangementKey, () => {
  it("answers with the new key", async () => {
    const added = await Effect.runPromise(
      addArrangementKey({ ...target, startingKey: "Bb" }, createSongs())
    );

    expect(added).toStrictEqual({
      id: "key-2",
      name: "Bb",
      startingKey: "Bb",
      endingKey: null,
    });
  });
});

describe(createChordChartSong, () => {
  it("adds the song with only the details given", async () => {
    const songs = createSongs();
    const result = await Effect.runPromise(
      createChordChartSong(
        { title: "New Song", author: "", ccliNumber: 7 },
        songs
      )
    );
    expect(songs.createSong).toHaveBeenCalledWith({
      title: "New Song",
      ccli_number: 7,
    });
    expect(result.song).toStrictEqual({
      id: "song-2",
      title: "New Song",
      author: "",
      ccliNumber: 7,
      copyright: null,
      notes: null,
    });
    expect(result.arrangements.map((item) => item.id)).toStrictEqual(["arr-1"]);
    expect(songs.createArrangement).not.toHaveBeenCalled();
  });

  it("creates a Default arrangement when Services made none", async () => {
    const songs = createSongs();
    songs.getSongArrangementsForEditing.mockReturnValue(
      Effect.succeed({ data: [], included: [] })
    );
    const result = await Effect.runPromise(
      createChordChartSong({ title: "New Song" }, songs)
    );
    expect(songs.createArrangement).toHaveBeenCalledWith("song-2", {
      chord_chart: "",
      chord_chart_key: null,
      name: "Default",
    });
    expect(result.arrangements).toHaveLength(1);
  });
});

describe(getChordChartPdf, () => {
  const pdfBytes = new TextEncoder().encode("%PDF-1.5 chart");

  it("opens a key's chord chart and returns the PDF Services rendered", async () => {
    const songs = createSongs();
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(new Response(pdfBytes, { status: 200 }));
    const pdf = await Effect.runPromise(
      getChordChartPdf(
        { songId: "song-1", arrangementId: "arr-1", keyId: "key-1" },
        { songs, fetch }
      )
    );
    expect(songs.openChartAttachment).toHaveBeenCalledWith(
      "/services/v2/songs/song-1/arrangements/arr-1/keys/key-1/attachments/chord_chart-key-1--"
    );
    expect(fetch.mock.calls[0]?.[0]).toBe("https://files.example/chart.pdf");
    expect(pdf).toStrictEqual({ data: bytesToBase64(pdfBytes) });
    expect(atob(pdf.data)).toBe("%PDF-1.5 chart");
  });

  it("opens the lyrics sheet without a key and reports failed downloads", async () => {
    const songs = createSongs();
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(new Response("gone", { status: 410 }));
    const exit = await Effect.runPromiseExit(
      getChordChartPdf(
        { songId: "song-1", arrangementId: "arr-1" },
        { songs, fetch }
      )
    );
    expect(songs.openChartAttachment).toHaveBeenCalledWith(
      "/services/v2/songs/song-1/arrangements/arr-1/attachments/lyric_chart-arr-1"
    );
    expect(JSON.stringify(exit)).toContain("ExternalServiceFailure");
  });

  it("reports a chart Planning Center has no attachment for as not found", async () => {
    const songs = createSongs();
    songs.openChartAttachment.mockReturnValue(
      Effect.fail(
        new PlanningCenterApiError({
          message:
            "Planning Center API error: 404 - The resource you requested could not be found",
          status: 404,
        })
      )
    );
    const fetch = vi.fn<typeof globalThis.fetch>();
    const exit = await Effect.runPromiseExit(
      getChordChartPdf(
        { songId: "song-1", arrangementId: "arr-1", keyId: "key-1" },
        { songs, fetch }
      )
    );
    expect(exit).toStrictEqual(
      Exit.fail(
        new NotFound({
          message: "Planning Center has no chart at this link.",
          resource: "chart",
        })
      )
    );
  });

  it("never opens a crafted id: open is a POST the read-only demo allows", async () => {
    const songs = createSongs();
    const fetch = vi.fn<typeof globalThis.fetch>();
    const exit = await Effect.runPromiseExit(
      getChordChartPdf(
        {
          songId: "song-1",
          arrangementId: "arr-1",
          keyId: "../../../../../people/v2/people/1",
        },
        { songs, fetch }
      )
    );
    expect(JSON.stringify(exit)).toContain("NotFound");
    expect(songs.openChartAttachment).not.toHaveBeenCalled();
  });

  it("downloads only an https link", async () => {
    const songs = createSongs();
    vi.mocked(songs.openChartAttachment).mockReturnValue(
      Effect.succeed("http://files.example/chart.pdf")
    );
    const fetch = vi.fn<typeof globalThis.fetch>();
    const exit = await Effect.runPromiseExit(
      getChordChartPdf(
        { songId: "song-1", arrangementId: "arr-1" },
        { songs, fetch }
      )
    );
    expect(JSON.stringify(exit)).toContain("secure link");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("refuses a PDF larger than the limit, declared or streamed", async () => {
    // A body whose cancel fails still reports the size, not a defect.
    const declaredCancel = vi.fn<() => never>(() => {
      throw new Error("stream already errored");
    });
    const declared = new Response(
      new ReadableStream<Uint8Array>({ cancel: declaredCancel }),
      {
        status: 200,
        headers: { "Content-Length": String(CHORD_CHART_PDF_MAX_BYTES + 1) },
      }
    );
    const chunk = new Uint8Array(CHORD_CHART_PDF_MAX_BYTES / 2 + 1);
    const cancel = vi.fn<() => void>();
    const streamed = new Response(
      new ReadableStream<Uint8Array>({
        pull: (controller) => {
          controller.enqueue(chunk);
        },
        cancel,
      }),
      { status: 200 }
    );
    for (const response of [declared, streamed]) {
      const fetch = vi
        .fn<typeof globalThis.fetch>()
        .mockResolvedValue(response);
      // oxlint-disable-next-line no-await-in-loop -- each case runs alone
      const exit = await Effect.runPromiseExit(
        getChordChartPdf(
          { songId: "song-1", arrangementId: "arr-1", keyId: "key-1" },
          { songs: createSongs(), fetch }
        )
      );
      expect(JSON.stringify(exit)).toContain("too large");
    }
    expect(declaredCancel).toHaveBeenCalledOnce();
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("stops downloading the PDF when the caller leaves", async () => {
    const events: string[] = [];
    const reading = Promise.withResolvers<null>();
    const body = new ReadableStream<Uint8Array>(
      {
        // Storage that never sends the rest: only a cancel ends this download.
        pull: async () => {
          events.push("reading");
          reading.resolve(null);
          await Promise.withResolvers<null>().promise;
        },
        cancel: () => {
          events.push("cancelled");
        },
      },
      { highWaterMark: 0 }
    );
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(new Response(body));
    const fiber = Effect.runFork(
      getChordChartPdf(
        { songId: "song-1", arrangementId: "arr-1", keyId: "key-1" },
        { songs: createSongs(), fetch }
      )
    );
    await reading.promise;
    await Effect.runPromise(Fiber.interrupt(fiber));
    expect(events).toStrictEqual(["reading", "cancelled"]);
  });
});
