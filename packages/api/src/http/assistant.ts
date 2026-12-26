import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import type { CallToolResult } from "@modelcontextprotocol/server";
/**
 * `/mcp`: the Model Context Protocol endpoint an AI assistant calls. The official SDK owns the
 * protocol (both current revisions, stateless); this owns who is calling, the Planning Center
 * budget, and one outcome line per tool, exactly as `ProcedureScope` does for the product API.
 *
 * Every tool only reads, and none reads who is on a team.
 */
import {
  findPlans,
  findPlansInput,
  findSongFiles,
  openSongFile,
  readSongDetails,
  readSongFileInput,
  reviewPlanSet,
  reviewSetInput,
  searchSongs,
  searchSongsInput,
  songDetailsInput,
  songFilesInput,
} from "@pcobooster/api/application/assistant-tools";
import {
  createRequestContext,
  RequestContext,
} from "@pcobooster/api/application/context";
import type { ApplicationFault } from "@pcobooster/api/application/errors";
import { requireFeatureFlag } from "@pcobooster/api/application/feature-flags";
import {
  createPlanningCenterAccessDependencies,
  PlanningCenterAccess,
  withPlanningCenterAccess,
} from "@pcobooster/api/application/planning-center-access";
import type {
  PlanningCenterAccessDependencies,
  PlanningCenterRequest,
} from "@pcobooster/api/application/planning-center-access";
import {
  ASSISTANT_SCOPE,
  assistantResource,
} from "@pcobooster/api/auth/assistant-sign-in";
import {
  createAuthTokenApi,
  getPlanningCenterToken,
} from "@pcobooster/api/auth/planning-center-token";
import {
  procedureLogFields,
  procedureOutcome,
} from "@pcobooster/api/http/outcome";
import {
  fromRequestFiber,
  IsolateServer,
  reportDroppedRows,
  writeOutcome,
} from "@pcobooster/api/http/procedure-scope";
import type { ProcedureScopeOptions } from "@pcobooster/api/http/procedure-scope";
import { readAssistantGrant } from "@pcobooster/api/modules/assistant/connections";
import type { AssistantGrant } from "@pcobooster/api/modules/assistant/connections";
import type { SongFileReading } from "@pcobooster/api/modules/assistant/song-files";
import { bytesToBase64 } from "@pcobooster/api/modules/planning-center/chord-charts";
import { PlanningCenterAccounting } from "@pcobooster/api/planning-center/accounting";
import { PlanningCenterPacing } from "@pcobooster/api/planning-center/pacing";
import { PlanningCenterRequestAccounting } from "@pcobooster/api/planning-center/request-accounting";
import { PLANNING_CENTER_REQUEST_CAP } from "@pcobooster/api/planning-center/request-budget";
import { Server, serverDependenciesForRequest } from "@pcobooster/api/server";
import type { ServerDependencies } from "@pcobooster/api/server";
import { ASSISTANT_PATH } from "@pcobooster/contracts/assistants";
import { Unauthenticated } from "@pcobooster/contracts/faults/unauthenticated";
import { Effect, Exit, Schema } from "effect";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpServerRequest from "effect/http/HttpServerRequest";
import * as HttpServerResponse from "effect/http/HttpServerResponse";

const INSTRUCTIONS =
  "Songs and service plans from this church's Planning Center, for choosing and reviewing worship sets. Start with search_songs: turn a theme, mood, or passage into many words and song titles you know, search them together, then judge the results yourself. Use song_details on a short list before recommending. When a song has no typed lyrics, look for its chart with song_files and read it with read_song_file. Everything is read-only, and nothing here says who is on a team.";

const UNEXPECTED_MESSAGE = "Something went wrong. Try again.";
const BEARER = /^Bearer (?<token>\S+)$/iu;
const UNAUTHORIZED = 401;

export type AssistantOptions = ProcedureScopeOptions & {
  /** How tools resolve Planning Center access; the Worker passes none. */
  readonly access?: PlanningCenterAccessDependencies;
};

/** Points the assistant at the sign-in that this resource accepts (RFC 9728). */
const signInChallenge = (publicOrigin: string, tokenRefused: boolean) =>
  HttpServerResponse.jsonUnsafe(
    {
      jsonrpc: "2.0",
      error: { code: -32_000, message: "Sign in to pcobooster.com" },
      id: null,
    },
    {
      status: UNAUTHORIZED,
      headers: {
        "www-authenticate": `Bearer ${tokenRefused ? 'error="invalid_token", ' : ""}resource_metadata="${publicOrigin}/.well-known/oauth-protected-resource${ASSISTANT_PATH}", scope="${ASSISTANT_SCOPE}"`,
      },
    }
  );

/** Reads as the one linked account the person allowed, never another of theirs. */
const accessForGrant = (
  server: ServerDependencies,
  grant: AssistantGrant
): PlanningCenterAccessDependencies => ({
  ...createPlanningCenterAccessDependencies(server),
  authorize: async () => {
    const tokenApi = createAuthTokenApi(server.auth);
    const accounts = await tokenApi.findAccounts(grant.userId);
    const account = accounts.find(({ id }) => id === grant.accountId);
    if (account === undefined) {
      throw new Unauthenticated({
        message:
          "This Planning Center account is no longer linked. Connect again from pcobooster.com.",
      });
    }
    const token = await getPlanningCenterToken(account, tokenApi);
    return {
      kind: "account",
      userId: grant.userId,
      ...token,
      accountId: account.id,
      account: { id: account.id, accountId: account.accountId },
    };
  },
});

type ToolServices = PlanningCenterRequest | Server | RequestContext;

type ToolProgram = Effect.Effect<
  CallToolResult["content"],
  ApplicationFault,
  ToolServices
>;

const asText = (
  program: Effect.Effect<object, ApplicationFault, ToolServices>
): ToolProgram =>
  program.pipe(
    Effect.map((answer) => [{ type: "text", text: JSON.stringify(answer) }])
  );

const asSongFile = (
  program: Effect.Effect<SongFileReading, ApplicationFault, ToolServices>
): ToolProgram =>
  program.pipe(
    Effect.map(({ answer, picture }) => {
      const text = { type: "text" as const, text: JSON.stringify(answer) };
      return picture === null
        ? [text]
        : [
            text,
            {
              type: "image" as const,
              data: bytesToBase64(picture),
              mimeType: "image/png",
            },
          ];
    })
  );

/** A schema as the SDK takes one: Standard Schema to validate with, JSON Schema to publish. */
const toolInput = <Input extends Schema.Decoder<unknown>>(schema: Input) =>
  Schema.toStandardJSONSchemaV1(Schema.toStandardSchemaV1(schema));

const readOnly = { readOnlyHint: true, openWorldHint: false } as const;

/** One MCP server per request: its tools run with that request's caller and budget. */
const createServer = (
  releaseVersion: string,
  run: (tool: string, program: ToolProgram) => Promise<CallToolResult>
): McpServer => {
  const server = new McpServer(
    { name: "pcobooster", title: "PCOBooster", version: releaseVersion },
    { instructions: INSTRUCTIONS }
  );
  server.registerTool(
    "search_songs",
    {
      title: "Search songs",
      description:
        "Search the church's song library by words, titles, authors, and themes, and by when each song was last scheduled, its key, and its tempo. Filtering by key or tempo reads 20 songs at a time, so continue with nextOffset when it finds too few.",
      inputSchema: toolInput(searchSongsInput),
      annotations: readOnly,
    },
    async (input) => await run("search_songs", asText(searchSongs(input)))
  );
  server.registerTool(
    "song_details",
    {
      title: "Read song details",
      description:
        "For a few songs: how often and in which keys each was used over the past year, where it is already planned, and its arrangements with key, tempo, length, sequence, and optionally the lyrics typed into Planning Center. A song without them may have a chart in song_files.",
      inputSchema: toolInput(songDetailsInput),
      annotations: readOnly,
    },
    async (input) => await run("song_details", asText(readSongDetails(input)))
  );
  server.registerTool(
    "song_files",
    {
      title: "List a song's files",
      description:
        "The files attached to a song, its arrangements, and their keys, such as chord charts and recordings, and which of them read_song_file can read.",
      inputSchema: toolInput(songFilesInput),
      annotations: readOnly,
    },
    async (input) => await run("song_files", asText(findSongFiles(input)))
  );
  server.registerTool(
    "read_song_file",
    {
      title: "Read a song's file",
      description:
        "The words and chords in one of a song's PDFs or plain text files. A page without text, such as a scan or sheet music, comes as a picture, one per answer.",
      inputSchema: toolInput(readSongFileInput),
      annotations: readOnly,
    },
    async (input) =>
      await run("read_song_file", asSongFile(openSongFile(input)))
  );
  server.registerTool(
    "find_plans",
    {
      title: "Find plans",
      description: "List service plans over 30 days, from today by default.",
      inputSchema: toolInput(findPlansInput),
      annotations: readOnly,
    },
    async (input) => await run("find_plans", asText(findPlans(input)))
  );
  server.registerTool(
    "review_set",
    {
      title: "Review a set",
      description:
        "A plan's order of service with each song's key and arrangement, how each key change will feel with ideas for the rough ones, songs also planned in the four weeks before, and the total length.",
      inputSchema: toolInput(reviewSetInput),
      annotations: readOnly,
    },
    async (input) => await run("review_set", asText(reviewPlanSet(input)))
  );
  return server;
};

/** The assistant's host, such as `claude.ai`, which is all the outcome line says about it. */
const assistantHost = (grant: AssistantGrant | null): string =>
  grant !== null && URL.canParse(grant.clientId)
    ? new URL(grant.clientId).host
    : "local";

export const assistantRoute = (options: AssistantOptions) =>
  Effect.gen(function* serveAssistant() {
    const httpRequest = yield* HttpServerRequest.HttpServerRequest;
    const request = yield* HttpServerRequest.toWeb(httpRequest).pipe(
      Effect.orDie
    );
    const isolate = yield* IsolateServer;
    const httpClient = yield* fromRequestFiber(HttpClient.HttpClient);
    const server = serverDependenciesForRequest(isolate.server);
    const { publicOrigin, devAuthBypass, releaseVersion } = server.config;
    const now = options.now ?? Date.now;

    const token = BEARER.exec(request.headers.get("authorization") ?? "")
      ?.groups?.token;
    const grant =
      token === undefined || devAuthBypass
        ? null
        : yield* Effect.promise(
            async () =>
              await readAssistantGrant(
                server.database,
                token,
                {
                  resource: assistantResource(publicOrigin),
                  scope: ASSISTANT_SCOPE,
                },
                new Date(now())
              )
          );
    // The local token shortcut signs every request in, here as on the product API.
    if (grant === null && !devAuthBypass) {
      return signInChallenge(publicOrigin, token !== undefined);
    }

    const context = createRequestContext(request);
    const access =
      options.access ??
      (grant === null ? undefined : accessForGrant(server, grant));
    // One budget for the whole request, however many tools an older client batches into it.
    const accounting = new PlanningCenterRequestAccounting({
      requestBudget: options.requestBudget ?? PLANNING_CENTER_REQUEST_CAP,
      priority: "interactive",
    });

    const runTool = (tool: string, program: ToolProgram) =>
      Effect.gen(function* runOneTool() {
        const procedure = `assistant.${tool}`;
        const startedAt = now();
        const exit = yield* withPlanningCenterAccess(
          Effect.gen(function* gated() {
            yield* requireFeatureFlag(yield* PlanningCenterAccess, "assistant");
            return yield* program;
          }),
          access
        ).pipe(
          Effect.provideService(RequestContext, context),
          Effect.provideService(Server, server),
          Effect.provideService(PlanningCenterAccounting, accounting),
          Effect.provideService(PlanningCenterPacing, options.pacer),
          Effect.provideService(HttpClient.HttpClient, httpClient),
          Effect.annotateLogs({ procedure, requestId: context.requestId }),
          Effect.withSpan(`api.${procedure}`),
          Effect.exit
        );
        const outcome = procedureOutcome(exit);
        const fields = procedureLogFields(
          {
            procedure,
            requestId: context.requestId,
            method: request.method,
            route: ASSISTANT_PATH,
            client: assistantHost(grant),
            appRelease: null,
            priority: "interactive",
            kind: "read",
            startedAt,
            accounting,
          },
          outcome,
          now()
        );
        yield* writeOutcome(isolate.report, fields, outcome);
        yield* reportDroppedRows(
          isolate.report,
          fields,
          accounting.droppedRows
        );
        if (Exit.isSuccess(exit)) {
          return { content: exit.value };
        }
        const message =
          outcome.kind === "fault" ? outcome.fault.message : UNEXPECTED_MESSAGE;
        return {
          content: [{ type: "text" as const, text: message }],
          isError: true as const,
        };
      });

    // The SDK calls tools from its own promises; they keep this request's logger and tracer.
    const services = yield* Effect.context();
    const handler = createMcpHandler(
      () =>
        createServer(
          releaseVersion,
          async (tool, program) =>
            await Effect.runPromiseWith(services)(runTool(tool, program))
        ),
      // Nothing to subscribe to, and a tool's answer is one JSON body.
      { responseMode: "json", keepAliveMs: 0, maxSubscriptions: 0 }
    );
    return yield* Effect.promise(async () => {
      const response = await handler.fetch(request);
      // Read here, so every tool has finished before the request's own services go away.
      const body = await response.text();
      return HttpServerResponse.fromWeb(
        new Response(body === "" ? null : body, response)
      );
    });
  });
