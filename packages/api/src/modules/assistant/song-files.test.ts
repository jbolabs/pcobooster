import {
  listSongFiles,
  MAX_FILE_COLLECTIONS,
  readSongFile,
} from "@pcobooster/api/modules/assistant/song-files";
import type { SongFilesService } from "@pcobooster/api/modules/assistant/song-files";
import { pdfWithPages } from "@pcobooster/api/testing/pdf";
import type { JsonObject } from "@pcobooster/planning-center-models/json";
import type { PCResource } from "@pcobooster/planning-center-models/types";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

const file = (id: string, attributes: JsonObject): PCResource => ({
  type: "Attachment",
  id,
  attributes: { pco_type: "AttachmentS3", downloadable: true, ...attributes },
});

const arrangement = (id: string, attributes: JsonObject): PCResource => ({
  type: "Arrangement",
  id,
  attributes,
});

const key = (id: string, arrangementId: string, name: string): PCResource => ({
  type: "Key",
  id,
  attributes: { starting_key: name },
  relationships: {
    arrangement: { data: { type: "Arrangement", id: arrangementId } },
  },
});

const chart = file("901", {
  filename: "Still Waters.pdf",
  content_type: "application/pdf",
  file_size: 52_000,
});
const recording = file("902", {
  filename: "demo.mp3",
  display_name: "Demo",
  content_type: "audio/mpeg",
});
const chordPro = file("903", { filename: "still-waters.cho" });
const locked = file("904", { filename: "locked.pdf", downloadable: false });

const ARRANGEMENT = "/services/v2/songs/1/arrangements/10";
const SIGNED = "https://files.s3.amazonaws.com/still-waters?signature=secret";

/** A church's files by the collection that holds them; opening one answers its signed link. */
const songsWith = (
  collections: Readonly<Record<string, readonly PCResource[]>>,
  keys: readonly PCResource[] = [key("20", "10", "C")]
): SongFilesService => ({
  getSongArrangementsWithKeys: () =>
    Effect.succeed({
      data: [
        arrangement("10", { name: "Acoustic" }),
        arrangement("11", { name: "Old", archived_at: "2025-01-01T00:00:00Z" }),
      ],
      included: [...keys],
    }),
  getAttachmentsPage: (path) =>
    Effect.succeed({
      data: [...(collections[path.replace(/\/attachments$/u, "")] ?? [])],
      next: null,
    }),
  openChartAttachment: () => Effect.succeed(SIGNED),
});

const serving =
  (body: BodyInit): typeof globalThis.fetch =>
  async (input) =>
    await Promise.resolve(
      input === SIGNED
        ? new Response(body)
        : new Response("not found", { status: 404 })
    );

const read = async (
  resource: PCResource,
  body: BodyInit,
  options: {
    fileId?: string;
    fromPage?: number;
    asPicture?: boolean;
  } = {}
) =>
  await Effect.runPromise(
    readSongFile(
      { songId: "1", arrangementId: "10", fileId: resource.id, ...options },
      songsWith({ [ARRANGEMENT]: [resource] }),
      serving(body)
    )
  );

describe(listSongFiles, () => {
  it("lists the song's, arrangements', and keys' files with where each belongs", async () => {
    const lyrics = file("lyric_chart-10", {
      pco_type: "AttachmentChart::Lyric",
      display_name: "Lyrics",
    });

    const listed = await Effect.runPromise(
      listSongFiles(
        "1",
        songsWith({
          "/services/v2/songs/1": [recording],
          [ARRANGEMENT]: [lyrics],
          [`${ARRANGEMENT}/keys/20`]: [chart],
        })
      )
    );

    expect(listed).toStrictEqual({
      files: [
        {
          id: "lyric_chart-10",
          name: "Lyrics",
          kind: "pdf",
          sizeBytes: null,
          arrangementId: "10",
          arrangement: "Acoustic",
          keyId: null,
          key: null,
          drawnFromTypedLyrics: true,
          readable: true,
        },
        {
          id: "902",
          name: "Demo",
          kind: "audio",
          sizeBytes: null,
          arrangementId: null,
          arrangement: null,
          keyId: null,
          key: null,
          drawnFromTypedLyrics: false,
          readable: false,
        },
        {
          id: "901",
          name: "Still Waters.pdf",
          kind: "pdf",
          sizeBytes: 52_000,
          arrangementId: "10",
          arrangement: "Acoustic",
          keyId: "20",
          key: "C",
          drawnFromTypedLyrics: false,
          readable: true,
        },
      ],
      truncated: false,
    });
  });

  it("says when a song has more keys than one call reads", async () => {
    const keys = Array.from({ length: MAX_FILE_COLLECTIONS }, (_, index) =>
      key(String(100 + index), "10", "C")
    );

    const listed = await Effect.runPromise(
      listSongFiles("1", songsWith({ [ARRANGEMENT]: [chart] }, keys))
    );

    expect(listed.files.map(({ id }) => id)).toStrictEqual(["901"]);
    expect(listed.truncated).toBeTruthy();
  });
});

describe(readSongFile, () => {
  it("reads a chord chart's words and chords", async () => {
    await expect(
      read(
        chart,
        pdfWithPages([["Verse 1", "C        F", "Lead me by still waters"]])
      )
    ).resolves.toStrictEqual({
      answer: {
        name: "Still Waters.pdf",
        totalPages: 1,
        pages: [{ page: 1, text: "Verse 1\nC F\nLead me by still waters" }],
        nextPage: null,
        note: null,
      },
      picture: null,
    });
  });

  it("continues a long PDF from its next page", async () => {
    const songbook = pdfWithPages(
      Array.from({ length: 10 }, (_, index) => [`Song ${index + 1}`])
    );

    const { answer: first } = await read(chart, songbook);
    const { answer: rest } = await read(chart, songbook, { fromPage: 9 });

    expect([
      first.totalPages,
      first.pages.length,
      first.nextPage,
    ]).toStrictEqual([10, 8, 9]);
    expect(rest.pages).toStrictEqual([
      { page: 9, text: "Song 9" },
      { page: 10, text: "Song 10" },
    ]);
    expect(rest.nextPage).toBeNull();
    await expect(read(chart, songbook, { fromPage: 11 })).rejects.toThrow(
      "This file doesn't have that many pages."
    );
  });

  it("sends a scan's pages as pictures, one per answer", async () => {
    const scan = pdfWithPages([
      ["Still Waters"],
      { draw: "0 0 612 792 re f" },
      { draw: "0 0 612 792 re f" },
    ]);

    const first = await read(chart, scan);
    const second = await read(chart, scan, { fromPage: 3 });

    expect(first.answer).toStrictEqual({
      name: "Still Waters.pdf",
      totalPages: 3,
      pages: [
        { page: 1, text: "Still Waters" },
        { page: 2, text: "" },
      ],
      nextPage: 3,
      note: "Page 2 is attached as a picture.",
    });
    expect(first.picture?.subarray(1, 4)).toStrictEqual(
      new TextEncoder().encode("PNG")
    );
    expect(second.answer.nextPage).toBeNull();
    expect(second.answer.note).toBe("Page 3 is attached as a picture.");
  });

  it("shows a page with text as a picture when asked", async () => {
    const { answer, picture } = await read(
      chart,
      pdfWithPages([["C        F", "Lead me by still waters"]]),
      { asPicture: true }
    );

    expect(answer.pages).toStrictEqual([
      { page: 1, text: "C F\nLead me by still waters" },
    ]);
    expect(answer.note).toBe("Page 1 is attached as a picture.");
    expect(picture?.subarray(1, 4)).toStrictEqual(
      new TextEncoder().encode("PNG")
    );
  });

  it("reads a plain text chart", async () => {
    const { answer } = await read(chordPro, "{title: Still}\r\n[C]Lead me\r\n");

    expect(answer.pages).toStrictEqual([
      { page: 1, text: "{title: Still}\n[C]Lead me" },
    ]);
  });

  it.each([
    [recording, "sound", "Only PDFs and plain text files can be read."],
    [
      locked,
      "%PDF-",
      "Planning Center doesn't allow this file to be downloaded.",
    ],
    [chart, "%PDF-broken", "This PDF is damaged or locked with a password."],
    [
      chordPro,
      new Uint8Array([255, 0, 1]),
      "This file isn't a PDF or plain text, so it can't be read.",
    ],
    [
      chart,
      new Uint8Array(8 * 1024 * 1024 + 1),
      "This file is over 8 MB, which is too large to read here.",
    ],
  ])("explains why it can't read file %#", async (resource, body, message) => {
    await expect(read(resource, body)).rejects.toThrow(message);
  });

  it("opens only files the song has", async () => {
    await expect(
      read(chart, pdfWithPages([["Words"]]), { fileId: "999" })
    ).rejects.toThrow("That file isn't here.");
  });
});
