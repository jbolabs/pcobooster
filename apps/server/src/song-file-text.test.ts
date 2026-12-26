import path from "node:path";

import { pdfWithPages } from "@pcobooster/api/testing/pdf";
import { convertV4MiniflareOptions } from "miniflare";
import { build } from "rolldown";
import { describe, expect, it } from "vitest";

import {
  createIsolatedMiniflare,
  LOCAL_WORKER_TEST_TIMEOUT_MS,
} from "../../../scripts/testing/miniflare";

describe("a song's PDF in workerd", () => {
  it(
    "reads its text without the browser and Node features PDF.js looks for",
    async () => {
      const { output } = await build({
        input: path.join(import.meta.dirname, "song-file-text.fixture.ts"),
        platform: "browser",
        write: false,
        output: { format: "esm", codeSplitting: false },
      });
      const worker = await createIsolatedMiniflare(
        "song-file-text",
        convertV4MiniflareOptions({
          modules: true,
          compatibilityDate: "2026-09-01",
          compatibilityFlags: ["nodejs_compat"],
          script: output[0].code,
        })
      );
      try {
        const response = await worker.dispatchFetch("http://localhost/", {
          method: "POST",
          body: pdfWithPages([["Lead me by still waters"], ["I will rest"]]),
        });

        await expect(response.json()).resolves.toMatchObject({
          totalPages: 2,
          pages: [
            { page: 1, text: "Lead me by still waters" },
            { page: 2, text: "I will rest" },
          ],
        });
      } finally {
        await worker.dispose();
      }
    },
    LOCAL_WORKER_TEST_TIMEOUT_MS
  );
});
