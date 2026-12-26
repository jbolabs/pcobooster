import { createAuth } from "@pcobooster/api/auth";
import {
  callbackFor,
  cookieHeader,
  createPkcePair,
  createPlanningCenterStub,
  signInNatively,
} from "@pcobooster/api/auth/native-sign-in.fixture";
import { createDatabase } from "@pcobooster/api/db/client";
import { httpClientFor } from "@pcobooster/api/testing/http-client";
import { pdfWithPages } from "@pcobooster/api/testing/pdf";
import {
  testFeatureFlags,
  testServer,
  testServerConfig,
} from "@pcobooster/api/testing/server";
import type { JsonObject } from "@pcobooster/planning-center-models/json";
import { Schema } from "effect";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { createLocalD1 } from "../../../scripts/database/local-d1";
import { LOCAL_WORKER_TEST_TIMEOUT_MS } from "../../../scripts/testing/miniflare";
import { serveHttpForTest } from "./test-http";
import type { HttpAppTest } from "./test-http";

const { runtime, binding } = await createLocalD1("assistant");
const database = createDatabase(binding);
const config = testServerConfig();
const origin = config.publicOrigin;
const NOW = new Date("2026-10-01T19:00:00Z");

/** Claude's published metadata documents, as served on 2026-12-24. */
const CLAUDE = "https://claude.ai/oauth/mcp-oauth-client-metadata";
const CLAUDE_CODE = "https://claude.ai/oauth/claude-code-client-metadata";
const metadataDocuments = {
  [CLAUDE]: {
    client_id: CLAUDE,
    client_name: "Claude",
    client_uri: "https://claude.ai",
    redirect_uris: ["https://claude.ai/api/mcp/auth_callback"],
    grant_types: [
      "authorization_code",
      "refresh_token",
      "urn:ietf:params:oauth:grant-type:jwt-bearer",
    ],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
  },
  [CLAUDE_CODE]: {
    client_id: CLAUDE_CODE,
    client_name: "Claude Code",
    client_uri: "https://claude.ai",
    redirect_uris: ["http://localhost/callback", "http://127.0.0.1/callback"],
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    application_type: "native",
    token_endpoint_auth_method: "none",
  },
};

const CHART_LINK = "https://files.s3.amazonaws.com/901?signature=secret";

const planningCenter = createPlanningCenterStub(async (input) => {
  await Promise.resolve();
  const url = input instanceof Request ? input.url : String(input);
  if (url === CHART_LINK) {
    return new Response(
      pdfWithPages([["Verse 1", "Lead me by still waters"], { draw: "" }])
    );
  }
  return url === CLAUDE || url === CLAUDE_CODE
    ? Response.json(metadataDocuments[url])
    : new Response("not found", { status: 404 });
});

const song = (id: string, attributes: JsonObject) => ({
  type: "Song",
  id,
  attributes: { hidden: false, ...attributes },
});

/** Planning Center's answers, and the credential each request carried. */
const credentials = new Set<string | null>();
const planningCenterApi = httpClientFor(async (input, init) => {
  await Promise.resolve();
  const request = new Request(input, init);
  credentials.add(request.headers.get("authorization"));
  const { pathname } = new URL(request.url);
  if (pathname === "/services/v2") {
    return Response.json({
      data: {
        type: "Organization",
        id: "1",
        attributes: { time_zone: "America/Los_Angeles" },
      },
    });
  }
  if (pathname === "/services/v2/songs") {
    return Response.json({
      data: [
        song("1", {
          title: "Abide",
          themes: "Rest, Surrender",
          last_scheduled_at: "2026-09-20T16:00:00Z",
        }),
        song("2", {
          title: "I Surrender",
          last_scheduled_at: "2026-03-08T17:00:00Z",
        }),
        song("3", { title: "King of Kings" }),
      ],
      included: [],
      links: {},
      meta: { total_count: 3, count: 3 },
    });
  }
  if (pathname === "/services/v2/songs/1/arrangements") {
    return Response.json({
      data: [
        { type: "Arrangement", id: "10", attributes: { name: "Acoustic" } },
      ],
      included: [],
      links: {},
    });
  }
  if (pathname === "/services/v2/songs/1/attachments") {
    return Response.json({ data: [], links: {} });
  }
  if (pathname === "/services/v2/songs/1/arrangements/10/attachments") {
    return Response.json({
      data: [
        {
          type: "Attachment",
          id: "901",
          attributes: {
            filename: "Abide.pdf",
            content_type: "application/pdf",
            pco_type: "AttachmentS3",
            downloadable: true,
          },
        },
      ],
      links: {},
    });
  }
  if (
    pathname === "/services/v2/songs/1/arrangements/10/attachments/901/open"
  ) {
    return Response.json({
      data: {
        type: "AttachmentActivity",
        id: "1",
        attributes: { attachment_url: CHART_LINK },
      },
    });
  }
  return new Response("not found", { status: 404 });
});

let app: HttpAppTest;
let appWithoutFlag: HttpAppTest;
const handler = async (request: Request): Promise<Response> =>
  await app.fetch(request);

const signInOnWeb = async (name: string): Promise<string> => {
  planningCenter.signInAs({
    sub: `person-${name}`,
    email: `${name}@example.com`,
    organizationId: `org-${name}`,
    organizationName: `${name} Church`,
  });
  const start = await handler(
    new Request(`${origin}/api/auth/sign-in/social`, {
      method: "POST",
      headers: { "content-type": "application/json", origin },
      body: JSON.stringify({
        provider: "planning-center",
        callbackURL: "/services",
        disableRedirect: true,
      }),
    })
  );
  const { url } = Schema.decodeUnknownSync(
    Schema.Struct({ url: Schema.String })
  )(await start.clone().json());
  const callback = await callbackFor(handler, origin, url, cookieHeader(start));
  return cookieHeader(start, callback);
};

interface Assistant {
  readonly clientId: string;
  readonly redirectUri: string;
}

const claude: Assistant = {
  clientId: CLAUDE,
  redirectUri: "https://claude.ai/api/mcp/auth_callback",
};

const startAuthorization = async (
  { clientId, redirectUri }: Assistant,
  challenge: string,
  cookie = ""
): Promise<Response> => {
  const query = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    code_challenge: challenge,
    code_challenge_method: "S256",
    scope: "services:read offline_access",
    state: "assistant-state",
    resource: `${origin}/mcp`,
  });
  return await handler(
    new Request(`${origin}/api/auth/oauth2/authorize?${query.toString()}`, {
      headers: { cookie },
    })
  );
};

/** Where the authorization endpoint sends the browser. */
const authorize = async (
  ...request: Parameters<typeof startAuthorization>
): Promise<URL> => {
  const response = await startAuthorization(...request);
  return new URL(response.headers.get("location") ?? "", origin);
};

const answerConsent = async (page: URL, cookie: string, accept: boolean) => {
  const response = await handler(
    new Request(`${origin}/api/auth/oauth2/consent`, {
      method: "POST",
      headers: { "content-type": "application/json", origin, cookie },
      body: JSON.stringify({ accept, oauth_query: page.search.slice(1) }),
    })
  );
  const { url } = Schema.decodeUnknownSync(
    Schema.Struct({ url: Schema.String })
  )(await response.json());
  return new URL(url);
};

const tokenResponse = Schema.Struct({
  access_token: Schema.String,
  refresh_token: Schema.String,
});

const requestToken = async (
  parameters: Readonly<Record<string, string>>
): Promise<Response> =>
  await handler(
    new Request(`${origin}/api/auth/oauth2/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        resource: `${origin}/mcp`,
        ...parameters,
      }).toString(),
    })
  );

const connect = async (cookie: string, assistant: Assistant = claude) => {
  const { verifier, challenge } = createPkcePair();
  const page = await authorize(assistant, challenge, cookie);
  const returned = await answerConsent(page, cookie, true);
  const response = await requestToken({
    grant_type: "authorization_code",
    code: returned.searchParams.get("code") ?? "",
    code_verifier: verifier,
    client_id: assistant.clientId,
    redirect_uri: assistant.redirectUri,
  });
  return Schema.decodeUnknownSync(tokenResponse)(await response.json());
};

const post = async (
  target: HttpAppTest,
  token: string | null,
  message: JsonObject
): Promise<Response> => {
  const headers = new Headers({
    accept: "application/json, text/event-stream",
    "content-type": "application/json",
    "mcp-protocol-version": "2025-11-25",
  });
  if (token !== null) {
    headers.set("authorization", `Bearer ${token}`);
  }
  return await target.fetch(
    new Request(`${origin}/mcp`, {
      method: "POST",
      headers,
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, ...message }),
    })
  );
};

/** The JSON-RPC result, from a JSON body or a one-event stream. */
const resultOf = async <Value>(
  response: Response,
  schema: Schema.Decoder<Value>
): Promise<Value> => {
  const body = await response.text();
  const data = body.split("\n").find((line) => line.startsWith("data: "));
  const { result } = Schema.decodeUnknownSync(
    Schema.Struct({ result: Schema.Unknown })
  )(JSON.parse(data?.slice("data: ".length) ?? body));
  return Schema.decodeUnknownSync(schema)(result);
};

const toolResult = Schema.Struct({
  content: Schema.TupleWithRest(
    Schema.Tuple([Schema.Struct({ text: Schema.String })]),
    [Schema.Struct({ data: Schema.String, mimeType: Schema.String })]
  ),
  isError: Schema.optional(Schema.Boolean),
});

const callTool = async (
  token: string,
  name: string,
  input: JsonObject,
  target = app
) => {
  const response = await post(target, token, {
    method: "tools/call",
    params: { name, arguments: input },
  });
  const { content, isError } = await resultOf(response, toolResult);
  const [{ text }, ...pictures] = content;
  return { text, isError: isError ?? false, pictures };
};

const connections = async (cookie: string, clientId?: string) =>
  await app
    .client({ httpHeaders: () => ({ cookie }) })
    .run((api) =>
      api.assistants.list({ query: clientId === undefined ? {} : { clientId } })
    );

describe(
  "an assistant's connection",
  {
    timeout: LOCAL_WORKER_TEST_TIMEOUT_MS,
  },
  () => {
    beforeAll(async () => {
      vi.stubGlobal("fetch", planningCenter.fetch);
      const auth = createAuth(config, database);
      await auth.$context;
      const parts = { config, database, auth };
      app = serveHttpForTest({
        server: testServer({
          ...parts,
          featureFlags: testFeatureFlags({ assistant: true }),
        }),
        httpClient: planningCenterApi,
      });
      appWithoutFlag = serveHttpForTest({
        server: testServer({ ...parts, featureFlags: testFeatureFlags() }),
        httpClient: planningCenterApi,
      });
    });

    afterAll(async () => {
      vi.unstubAllGlobals();
      await runtime.dispose();
    });

    it("leads a signed-out assistant from /mcp to sign-in", async () => {
      const refused = await post(app, null, { method: "tools/list" });
      const resource = await app.fetch(
        new Request(`${origin}/.well-known/oauth-protected-resource/mcp`)
      );
      const authorizationServer = await app.fetch(
        new Request(`${origin}/.well-known/oauth-authorization-server/api/auth`)
      );

      expect(refused.status).toBe(401);
      expect(refused.headers.get("www-authenticate")).toBe(
        'Bearer resource_metadata="http://localhost:3000/.well-known/oauth-protected-resource/mcp", scope="services:read"'
      );
      await expect(resource.json()).resolves.toMatchObject({
        resource: "http://localhost:3000/mcp",
        authorization_servers: ["http://localhost:3000/api/auth"],
        scopes_supported: ["services:read"],
      });
      await expect(authorizationServer.json()).resolves.toMatchObject({
        issuer: "http://localhost:3000/api/auth",
        authorization_endpoint:
          "http://localhost:3000/api/auth/oauth2/authorize",
        token_endpoint: "http://localhost:3000/api/auth/oauth2/token",
        code_challenge_methods_supported: ["S256"],
        client_id_metadata_document_supported: true,
        scopes_supported: ["services:read", "offline_access"],
      });
    });

    it("keeps the request while a signed-out person signs in", async () => {
      const page = await authorize(claude, createPkcePair().challenge);
      const cookie = await signInOnWeb("signed-out");

      const returned = await answerConsent(page, cookie, true);

      expect(page.pathname).toBe("/connect");
      expect(`${returned.origin}${returned.pathname}`).toBe(claude.redirectUri);
      expect(returned.searchParams.get("code")).toMatch(/^\w{32}$/u);
      expect(returned.searchParams.get("state")).toBe("assistant-state");
    });

    it("tells the assistant what is wrong with its input", async () => {
      const cookie = await signInOnWeb("input");
      const { access_token: token } = await connect(cookie);

      const answer = await callTool(token, "search_songs", { maxBpm: "slow" });

      expect(answer.isError).toBeTruthy();
      expect(answer.text).toContain("maxBpm");
    });

    it("searches songs once the person allows it", async () => {
      vi.setSystemTime(NOW);
      const cookie = await signInOnWeb("search");
      const { access_token: token } = await connect(cookie);

      const { text } = await callTool(token, "search_songs", {
        words: ["surrender"],
        notScheduledForDays: 60,
      });

      expect(JSON.parse(text)).toStrictEqual({
        songs: [
          {
            id: "2",
            title: "I Surrender",
            author: "",
            themes: "",
            matched: ["surrender"],
            lastScheduled: "2026-03-08",
            daysSinceScheduled: 207,
          },
        ],
        matches: 1,
        librarySize: 3,
        libraryTruncated: false,
        nextOffset: null,
      });
      expect(credentials).toStrictEqual(
        new Set(["Bearer access-person-search"])
      );
      vi.useRealTimers();
    });

    it("finds and reads a song's chart without passing on its link", async () => {
      const { access_token: token } = await connect(await signInOnWeb("chart"));

      const listed = await callTool(token, "song_files", { songId: "1" });
      const chart = await callTool(token, "read_song_file", {
        songId: "1",
        arrangementId: "10",
        fileId: "901",
      });

      expect(JSON.parse(listed.text)).toMatchObject({
        files: [{ id: "901", arrangementId: "10", readable: true }],
        truncated: false,
      });
      expect(JSON.parse(chart.text)).toStrictEqual({
        name: "Abide.pdf",
        totalPages: 2,
        pages: [
          { page: 1, text: "Verse 1\nLead me by still waters" },
          { page: 2, text: "" },
        ],
        nextPage: null,
        note: "Page 2 is attached as a picture.",
      });
      expect(
        chart.pictures.map(({ data, mimeType }) => [
          mimeType,
          atob(data).slice(1, 4),
        ])
      ).toStrictEqual([["image/png", "PNG"]]);
      expect(chart.text).not.toContain("signature");
    });

    it("offers only tools that read", async () => {
      const { access_token: token } = await connect(await signInOnWeb("tools"));

      const { tools } = await resultOf(
        await post(app, token, { method: "tools/list" }),
        Schema.Struct({
          tools: Schema.Array(
            Schema.Struct({
              name: Schema.String,
              annotations: Schema.Struct({ readOnlyHint: Schema.Boolean }),
              inputSchema: Schema.Struct({ type: Schema.String }),
            })
          ),
        })
      );

      expect(
        tools.map(({ name, annotations, inputSchema }) => [
          name,
          annotations.readOnlyHint,
          inputSchema.type,
        ])
      ).toStrictEqual([
        ["search_songs", true, "object"],
        ["song_details", true, "object"],
        ["song_files", true, "object"],
        ["read_song_file", true, "object"],
        ["find_plans", true, "object"],
        ["review_set", true, "object"],
      ]);
    });

    it("asks a signed-out person to sign in, and tells the assistant when they decline", async () => {
      const { challenge } = createPkcePair();
      const signedOut = await authorize(claude, challenge);
      const cookie = await signInOnWeb("decline");
      const page = await authorize(claude, challenge, cookie);
      const returned = await answerConsent(page, cookie, false);

      expect(signedOut.pathname).toBe("/connect");
      expect(page.pathname).toBe("/connect");
      expect(`${returned.origin}${returned.pathname}`).toBe(claude.redirectUri);
      expect(returned.searchParams.get("error")).toBe("access_denied");
      expect(returned.searchParams.get("state")).toBe("assistant-state");
    });

    it("accepts an assistant on this computer at any port", async () => {
      const cookie = await signInOnWeb("local");
      const { access_token: token } = await connect(cookie, {
        clientId: CLAUDE_CODE,
        redirectUri: "http://localhost:53921/callback",
      });

      const { isError } = await callTool(token, "search_songs", {});

      expect(isError).toBeFalsy();
    });

    it("refuses apps it doesn't know and addresses they didn't publish", async () => {
      const cookie = await signInOnWeb("unknown");
      const { challenge } = createPkcePair();
      const unknown = await startAuthorization(
        {
          clientId: "https://evil.example/client.json",
          redirectUri: "https://evil.example/cb",
        },
        challenge,
        cookie
      );
      const elsewhere = await authorize(
        { clientId: CLAUDE, redirectUri: "https://evil.example/cb" },
        challenge,
        cookie
      );

      expect(unknown.status).toBe(400);
      expect(elsewhere.origin).toBe(origin);
      expect(elsewhere.searchParams.get("error")).toBe("invalid_redirect");
    });

    it("keeps assistant tokens and app sessions apart", async () => {
      const cookie = await signInOnWeb("apart");
      const { access_token: token } = await connect(cookie);
      const { token: session } = await signInNatively(handler, origin);

      const withSession = await post(app, session, { method: "tools/list" });
      const status = await app
        .client({ httpHeaders: () => ({ authorization: `Bearer ${token}` }) })
        .run((api) => api.session.status());

      expect(withSession.status).toBe(401);
      expect(withSession.headers.get("www-authenticate")).toContain(
        'error="invalid_token"'
      );
      expect(status.authenticated).toBeFalsy();
    });

    it("refreshes, then stops at once when the person disconnects it", async () => {
      const cookie = await signInOnWeb("leaver");
      const first = await connect(cookie);
      const refresh = async (refreshToken: string) =>
        await requestToken({
          grant_type: "refresh_token",
          refresh_token: refreshToken,
          client_id: CLAUDE,
        });
      const refreshed = await refresh(first.refresh_token);
      const second = Schema.decodeUnknownSync(tokenResponse)(
        await refreshed.json()
      );
      const before = await callTool(second.access_token, "search_songs", {});
      const listed = await connections(cookie, CLAUDE);
      const [connection] = listed.connected;
      await app.client({ httpHeaders: () => ({ cookie }) }).run((api) =>
        api.assistants.disconnect({
          params: { assistantId: connection?.id ?? "" },
        })
      );
      const after = await post(app, second.access_token, {
        method: "tools/list",
      });
      const refreshedAfter = await refresh(second.refresh_token);

      expect(before.isError).toBeFalsy();
      expect({ ...listed, connected: [] }).toStrictEqual({
        url: "http://localhost:3000/mcp",
        organizationName: "leaver Church",
        requesting: { name: "Claude" },
        connected: [],
      });
      expect(connection).toMatchObject({
        name: "Claude",
        organizationName: "leaver Church",
      });
      expect([after.status, refreshedAfter.status]).toStrictEqual([401, 400]);
    });

    it("won't disconnect someone else's assistant", async () => {
      const owner = await signInOnWeb("owner");
      await connect(owner);
      const { connected } = await connections(owner);
      const stranger = await signInOnWeb("stranger");

      await expect(
        app.client({ httpHeaders: () => ({ cookie: stranger }) }).run((api) =>
          api.assistants.disconnect({
            params: { assistantId: connected[0]?.id ?? "" },
          })
        )
      ).rejects.toThrow("already disconnected");
      await expect(connections(owner)).resolves.toMatchObject({
        connected: [{ name: "Claude" }],
      });
    });

    it("reads nothing while the feature is off for the person", async () => {
      const { access_token: token } = await connect(await signInOnWeb("off"));

      await expect(
        callTool(token, "search_songs", {}, appWithoutFlag)
      ).resolves.toStrictEqual({
        text: "Connecting an assistant is not enabled.",
        isError: true,
        pictures: [],
      });
    });
  }
);
