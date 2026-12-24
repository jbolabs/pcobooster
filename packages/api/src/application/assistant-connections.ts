/** The Connect page's data: how to connect an assistant, and the ones already connected. */
import { RequestContext } from "@pcobooster/api/application/context";
import type { ApplicationFault } from "@pcobooster/api/application/errors";
import { assistantResource } from "@pcobooster/api/auth/assistant-sign-in";
import {
  getSelectedPlanningCenterAccountId,
  linkedPlanningCenterAccounts,
} from "@pcobooster/api/auth/planning-center-session";
import { createAuthTokenApi } from "@pcobooster/api/auth/planning-center-token";
import {
  endAssistantConnection,
  listConnectedAssistants,
  readAssistantName,
} from "@pcobooster/api/modules/assistant/connections";
import { getPlanningCenterAccountIdentity } from "@pcobooster/api/modules/planning-center/account-identities";
import { Server } from "@pcobooster/api/server";
import type { ServerDependencies } from "@pcobooster/api/server";
import { NotFound } from "@pcobooster/contracts/faults/not-found";
import { PersistenceFailure } from "@pcobooster/contracts/faults/persistence-failure";
import { Unauthenticated } from "@pcobooster/contracts/faults/unauthenticated";
import type {
  AssistantConnections,
  AssistantsDisconnectInput,
  AssistantsListInput,
} from "@pcobooster/contracts/http/assistants";
import { Effect } from "effect";

const persist = <Value>(operation: string, run: () => Promise<Value>) =>
  Effect.tryPromise({
    try: run,
    catch: (cause) =>
      new PersistenceFailure({
        detail: "Could not load connected assistants.",
        operation,
        cause,
      }),
  });

/** The signed-in user's id, read past the session cookie's short cache. */
const signedInUserId = ({
  auth,
}: Pick<ServerDependencies, "auth">): Effect.Effect<
  string,
  ApplicationFault,
  RequestContext
> =>
  Effect.gen(function* readUser() {
    const { headers } = yield* RequestContext;
    const session = yield* persist(
      "read-session",
      async () =>
        await auth.api.getSession({
          headers,
          query: { disableCookieCache: true },
        })
    );
    return session === null
      ? yield* Effect.fail(new Unauthenticated({ message: "Sign in required" }))
      : session.user.id;
  });

export const listAssistants = (
  input: AssistantsListInput
): Effect.Effect<
  AssistantConnections,
  ApplicationFault,
  RequestContext | Server
> =>
  Effect.gen(function* readConnections() {
    const server = yield* Server;
    const { request } = yield* RequestContext;
    const url = assistantResource(server.config.publicOrigin);
    // The local token shortcut has no user, and `/mcp` answers without one there.
    if (server.config.devAuthBypass) {
      return { url, organizationName: null, requesting: null, connected: [] };
    }
    const userId = yield* signedInUserId(server);
    const { auth, database } = server;
    return yield* persist("list-assistants", async () => {
      const accounts = linkedPlanningCenterAccounts(
        await createAuthTokenApi(auth).findAccounts(userId)
      );
      const selectedId = getSelectedPlanningCenterAccountId(request);
      const account =
        accounts.find(({ id }) => id === selectedId) ?? accounts.at(0);
      const [identity, name, connected] = await Promise.all([
        account === undefined
          ? null
          : getPlanningCenterAccountIdentity(account.id, database),
        input.clientId === undefined
          ? null
          : readAssistantName(database, input.clientId),
        listConnectedAssistants(database, userId),
      ]);
      return {
        url,
        organizationName: identity?.organizationName ?? null,
        requesting: name === null ? null : { name },
        connected,
      };
    });
  });

export const disconnectAssistant = (
  input: AssistantsDisconnectInput
): Effect.Effect<
  { readonly disconnected: true },
  ApplicationFault,
  RequestContext | Server
> =>
  Effect.gen(function* disconnect() {
    const server = yield* Server;
    const userId = yield* signedInUserId(server);
    const ended = yield* persist(
      "disconnect-assistant",
      async () =>
        await endAssistantConnection(server.database, userId, input.assistantId)
    );
    return ended
      ? { disconnected: true as const }
      : yield* Effect.fail(
          new NotFound({
            message: "That assistant is already disconnected.",
            resource: "assistant",
          })
        );
  });
