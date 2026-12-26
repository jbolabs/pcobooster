// oxlint-disable-next-line typescript/triple-slash-reference -- an import cannot carry an ambient module to apps/server, which type-checks this file too
/// <reference path="./pdfium-wasm.d.ts" />
/**
 * One PDF page drawn as a PNG, for pages whose words and notes are not text: scans and engraved
 * sheet music. PDFium draws it in Workers, where there is no canvas. Assistants cap an answer's
 * size, so the picture keeps as many shades of gray as fit, then shrinks.
 */
import { crc32, deflateSync } from "node:zlib";

import { ExternalServiceFailure } from "@pcobooster/contracts/faults/external-service-failure";
import { Effect } from "effect";

/** About 96,000 characters once encoded, inside Claude's limit of roughly 150,000 per answer. */
export const MAX_PICTURE_BYTES = 72_000;
/** The page's longer side in pixels, largest first. Models read little more from a larger one. */
const LONG_SIDES = [1600, 1200, 900] as const;
/** Bits per pixel: 16 shades, 4 shades, then black and white. */
const DEPTHS = [4, 2, 1] as const;

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
const WHITE = 255;
const BITS_PER_BYTE = 8;

const joinBytes = (parts: readonly Uint8Array[]): Uint8Array => {
  const joined = new Uint8Array(
    parts.reduce((total, part) => total + part.length, 0)
  );
  let offset = 0;
  for (const part of parts) {
    joined.set(part, offset);
    offset += part.length;
  }
  return joined;
};

const uint32 = (value: number): Uint8Array => {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value);
  return bytes;
};

const pngChunk = (type: string, data: Uint8Array): Uint8Array => {
  const body = joinBytes([new TextEncoder().encode(type), data]);
  return joinBytes([uint32(data.length), body, uint32(crc32(body))]);
};

interface GrayImage {
  readonly width: number;
  readonly height: number;
  /** One byte per pixel, 0 black to 255 white. */
  readonly data: Uint8Array;
}

/** Packs pixels into rows of `depth` bits each, with PNG's leading filter byte (none). */
const packRows = (
  { width, height, data }: GrayImage,
  depth: (typeof DEPTHS)[number]
): Uint8Array<ArrayBuffer> => {
  const perByte = BITS_PER_BYTE / depth;
  const rowBytes = 1 + Math.ceil(width / perByte);
  const lightest = 2 ** depth - 1;
  const rows = new Uint8Array(rowBytes * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const shade = Math.round(
        ((data[y * width + x] ?? WHITE) / WHITE) * lightest
      );
      const at = y * rowBytes + 1 + Math.floor(x / perByte);
      const shift = BITS_PER_BYTE - depth * ((x % perByte) + 1);
      rows[at] = (rows[at] ?? 0) + shade * 2 ** shift;
    }
  }
  return rows;
};

const encodePng = (
  image: GrayImage,
  depth: (typeof DEPTHS)[number]
): Uint8Array =>
  joinBytes([
    PNG_SIGNATURE,
    pngChunk(
      "IHDR",
      joinBytes([
        uint32(image.width),
        uint32(image.height),
        // Grayscale, then PNG's only compression and filter methods, not interlaced.
        new Uint8Array([depth, 0, 0, 0, 0]),
      ])
    ),
    pngChunk("IDAT", deflateSync(packRows(image, depth))),
    pngChunk("IEND", new Uint8Array()),
  ]);

/** PDFium's code is several megabytes, so it loads only when a page has to be drawn. */
const openPdfium = async () => {
  const [{ PDFiumLibrary }, { default: wasm }] = await Promise.all([
    import("@hyzyla/pdfium"),
    import("@hyzyla/pdfium/pdfium.wasm"),
  ]);
  const { promise: failed, reject } = Promise.withResolvers<never>();
  return await Promise.race([
    PDFiumLibrary.init({
      // Workers can't compile WebAssembly from bytes; the bundler hands over a compiled module.
      instantiateWasm: (imports, done) => {
        void (async () => {
          try {
            done(await WebAssembly.instantiate(wasm, imports), wasm);
          } catch (error) {
            reject(error);
          }
        })();
      },
    }),
    failed,
  ]);
};

const drawFailed = (cause: unknown) =>
  new ExternalServiceFailure({
    message: "This PDF's page could not be drawn.",
    service: "planning-center",
    cause,
  });

/** The page as a PNG; null when it is too detailed to fit even at its smallest. */
export const drawPdfPage = (
  bytes: Uint8Array,
  pageNumber: number
): Effect.Effect<Uint8Array | null, ExternalServiceFailure> =>
  Effect.gen(function* drawPage() {
    const library = yield* Effect.acquireRelease(
      Effect.tryPromise({ try: openPdfium, catch: drawFailed }),
      (opened) =>
        Effect.sync(() => {
          opened.destroy();
        })
    );
    const document = yield* Effect.acquireRelease(
      Effect.tryPromise({
        try: async () => await library.loadDocument(bytes),
        catch: drawFailed,
      }),
      (opened) =>
        Effect.sync(() => {
          opened.destroy();
        })
    );
    const page = yield* Effect.try({
      try: () => document.getPage(pageNumber - 1),
      catch: drawFailed,
    });
    const { originalWidth, originalHeight } = page.getOriginalSize();
    for (const longSide of LONG_SIDES) {
      const image = yield* Effect.tryPromise({
        try: async () =>
          await page.render({
            scale: longSide / Math.max(originalWidth, originalHeight),
            colorSpace: "Gray",
            render: "bitmap",
          }),
        catch: drawFailed,
      });
      for (const depth of DEPTHS) {
        const png = encodePng(image, depth);
        if (png.length <= MAX_PICTURE_BYTES) {
          return png;
        }
      }
    }
    return null;
  }).pipe(Effect.scoped);
