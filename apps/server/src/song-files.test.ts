/** Adding a file to a song and removing it, from the product client to what Planning Center gets. */
import type { RequestAuthentication } from "@pcobooster/api/application/planning-center-access";
import {
  createPlanningCenterReadCaches,
  createPlanningCenterServices,
} from "@pcobooster/api/planning-center/services/factory";
import { httpClientFor } from "@pcobooster/api/testing/http-client";
import { testFeatureFlags, testServer } from "@pcobooster/api/testing/server";
import { Schema } from "effect";
import { describe, expect, it } from "vitest";

import { serveHttpForTest } from "./test-http";

const account: RequestAuthentication = {
  kind: "account",
  userId: "user-1",
  accessToken: "files-test-token",
  accountId: "account-1",
  account: { id: "account-1", accountId: "provider-account-1" },
  scopes: ["services"],
};

const jsonBody = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.MutableJson)
);

/** A form's file as its name, type, and text; anything else as the JSON sent. */
const describeBody = async (request: Request) => {
  const type = request.headers.get("content-type") ?? "";
  if (type.startsWith("multipart/form-data")) {
    const form = await request.formData();
    const file = form.get("file");
    return file instanceof File
      ? [file.name, file.type, await file.text()]
      : file;
  }
  return request.method === "DELETE" ? null : jsonBody(await request.text());
};

const setup = () => {
  const sent: unknown[] = [];
  const httpClient = httpClientFor(async (input, init) => {
    const request = new Request(input, init);
    sent.push([
      request.method,
      request.url,
      request.headers.get("authorization"),
      await describeBody(request),
    ]);
    if (request.method === "DELETE") {
      return new Response(null, { status: 204 });
    }
    return Response.json(
      request.url.endsWith("/v2/files")
        ? { data: [{ type: "File", id: "us1-1620", attributes: {} }] }
        : {
            data: {
              type: "Attachment",
              id: "77",
              attributes: {
                filename: "Lead sheet.pdf",
                content_type: "application/pdf",
                file_size: 5,
              },
            },
          }
    );
  });
  const app = serveHttpForTest({
    server: testServer({
      featureFlags: testFeatureFlags({ chordCharts: true }),
    }),
    access: {
      authorize: async () => await Promise.resolve(account),
      createServices: () =>
        createPlanningCenterServices(
          "files-test-token",
          "America/Los_Angeles",
          httpClient,
          createPlanningCenterReadCaches(null)
        ),
      presentationMode: () => false,
      presentationSeed: "seed",
    },
  });
  return { client: app.client(), sent };
};

const params = { songId: "1", arrangementId: "2" };

describe("files on a song", () => {
  it("uploads the bytes as they are, then attaches them to one key", async () => {
    const { client, sent } = setup();
    const added = await client.run((api) =>
      api.songs.addAttachment({
        params,
        query: {
          keyId: "3",
          filename: " Lead sheet.pdf ",
          contentType: "application/pdf",
        },
        payload: new TextEncoder().encode("%PDF-"),
      })
    );
    expect([added.id, added.keyId, added.kind]).toStrictEqual([
      "77",
      "3",
      "pdf",
    ]);
    expect(sent).toStrictEqual([
      [
        "POST",
        "https://upload.planningcenteronline.com/v2/files",
        "Bearer files-test-token",
        ["Lead sheet.pdf", "application/pdf", "%PDF-"],
      ],
      [
        "POST",
        "https://api.planningcenteronline.com/services/v2/songs/1/arrangements/2/keys/3/attachments",
        "Bearer files-test-token",
        {
          data: {
            type: "Attachment",
            attributes: {
              file_upload_identifier: "us1-1620",
              filename: "Lead sheet.pdf",
            },
          },
        },
      ],
    ]);
  });

  it.each([
    ["an empty file", 0, "This file is empty."],
    ["one over the limit", 25 * 1024 * 1024 + 1, "Files can be up to 25 MB."],
  ])("refuses %s before Planning Center hears of it", async (_, size, why) => {
    const { client, sent } = setup();
    await expect(
      client.run((api) =>
        api.songs.addAttachment({
          params,
          query: { filename: "Stems.wav" },
          payload: new Uint8Array(size),
        })
      )
    ).rejects.toThrow(why);
    expect(sent).toStrictEqual([]);
  });

  it("attaches a link to one key without fetching it", async () => {
    const { client, sent } = setup();
    await client.run((api) =>
      api.songs.addLink({
        params,
        payload: {
          keyId: "3",
          url: "https://youtu.be/abc123DEF45",
          name: "YouTube",
        },
      })
    );
    expect(sent).toStrictEqual([
      [
        "POST",
        "https://api.planningcenteronline.com/services/v2/songs/1/arrangements/2/keys/3/attachments",
        "Bearer files-test-token",
        {
          data: {
            type: "Attachment",
            attributes: {
              remote_link: "https://youtu.be/abc123DEF45",
              filename: "YouTube",
            },
          },
        },
      ],
    ]);
  });

  it("removes a file from every key", async () => {
    const { client, sent } = setup();
    await client.run((api) =>
      api.songs.removeAttachment({
        params: { ...params, attachmentId: "77" },
        query: {},
      })
    );
    expect(sent).toStrictEqual([
      [
        "DELETE",
        "https://api.planningcenteronline.com/services/v2/songs/1/arrangements/2/attachments/77",
        "Bearer files-test-token",
        null,
      ],
    ]);
  });
});
