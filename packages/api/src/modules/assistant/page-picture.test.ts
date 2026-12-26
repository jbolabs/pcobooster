import { crc32, inflateSync } from "node:zlib";

import {
  drawPdfPage,
  MAX_PICTURE_BYTES,
} from "@pcobooster/api/modules/assistant/page-picture";
import { pdfWithPages } from "@pcobooster/api/testing/pdf";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";

/** Reads a PNG's chunks, checking each one's checksum with Node's own. */
const readPng = (png: Uint8Array) => {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const chunks = new Map<string, Uint8Array>();
  let intact = true;
  for (let at = 8; at < png.length;) {
    const length = view.getUint32(at);
    const body = png.subarray(at + 4, at + 8 + length);
    intact &&= view.getUint32(at + 8 + length) === crc32(body);
    chunks.set(new TextDecoder().decode(body.subarray(0, 4)), body.subarray(4));
    at += length + 12;
  }
  const header = chunks.get("IHDR") ?? new Uint8Array(13);
  const size = new DataView(header.buffer, header.byteOffset);
  return {
    intact,
    width: size.getUint32(0),
    height: size.getUint32(4),
    depth: header[8],
    rows: inflateSync(chunks.get("IDAT") ?? new Uint8Array()),
  };
};

const draw = async (content: string) =>
  await Effect.runPromise(drawPdfPage(pdfWithPages([{ draw: content }]), 1));

describe(drawPdfPage, () => {
  it("draws a page's shapes in gray, 1,600 pixels tall", async () => {
    // The left half black, the right half white.
    const png = readPng((await draw("0 0 306 792 re f")) ?? new Uint8Array());
    const rowBytes = 1 + Math.ceil(png.width / 2);
    const middle = png.rows.subarray(800 * rowBytes, 801 * rowBytes);

    expect([png.intact, png.width, png.height, png.depth]).toStrictEqual([
      true,
      1236,
      1600,
      4,
    ]);
    expect(png.rows).toHaveLength(rowBytes * 1600);
    expect([middle[0], middle[10], middle[rowBytes - 10]]).toStrictEqual([
      0, 0x00, 0xff,
    ]);
  });

  it("keeps a detailed page small enough to send", async () => {
    const lines = Array.from({ length: 30_000 }, (_, index) => {
      const x = (index * 7919) % 612;
      const y = (index * 104_729) % 792;
      return `${(index % 10) / 10} g ${x} ${y} ${3 + (index % 7)} ${2 + (index % 5)} re f`;
    });

    const picture = await draw(lines.join("\n"));
    const png = readPng(picture ?? new Uint8Array());

    expect(png.intact).toBeTruthy();
    expect(png.depth).toBeLessThan(4);
    expect(picture?.length).toBeLessThanOrEqual(MAX_PICTURE_BYTES);
  });
});
