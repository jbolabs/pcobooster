import { cimd } from "@better-auth/cimd";
/**
 * How an AI assistant (Claude, ChatGPT) signs in: OAuth 2.1 with PKCE, through Better Auth's `mcp`
 * plugin. The person signs in with Planning Center as usual, allows the assistant on `/connect`,
 * and the assistant gets tokens that work on `/mcp` and nowhere else.
 *
 * - No registration endpoint. An assistant's `client_id` is the URL of a document it publishes
 *   (a Client ID Metadata Document), and only the hosts below are read.
 * - Tokens are opaque and stored hashed, so every call reads them from D1 and disconnecting an
 *   assistant takes effect on its next call.
 * - Consent is stored per Planning Center account: the one selected when the person allows it is
 *   the only one the assistant reads.
 */
import { getCurrentAuthEndpointContext } from "@better-auth/core/context";
import { mcp } from "@better-auth/mcp";
import {
  linkedPlanningCenterAccounts,
  PLANNING_CENTER_SELECTED_ACCOUNT_COOKIE,
} from "@pcobooster/api/auth/planning-center-session";
import { readCookie } from "@pcobooster/api/http/cookies";
import {
  ASSISTANT_CONNECT_PATH,
  ASSISTANT_PATH,
} from "@pcobooster/contracts/assistants";

/** The one permission an assistant can hold: reading songs and plans. */
export const ASSISTANT_SCOPE = "services:read";
/** Lets the assistant refresh its token, so the person allows it once. */
const STAY_SIGNED_IN_SCOPE = "offline_access";

/** Hosts whose apps may ask to connect, by where they publish their metadata document. */
const ASSISTANT_HOSTS: ReadonlySet<string> = new Set([
  "claude.ai",
  "claude.com",
  "chatgpt.com",
  "openai.com",
]);

export const isAssistantClientId = (clientId: string): boolean => {
  if (!URL.canParse(clientId)) {
    return false;
  }
  const { protocol, host } = new URL(clientId);
  return protocol === "https:" && ASSISTANT_HOSTS.has(host);
};

/** The resource assistant tokens are for, which is also the URL a person gives the assistant. */
export const assistantResource = (publicOrigin: string): string =>
  `${publicOrigin}${ASSISTANT_PATH}`;

/**
 * Workers reach only public addresses and reject `redirect: "error"`. A redirect comes back as a
 * 3xx, which the plugin refuses like any other answer that isn't the document.
 */
const fetchMetadataDocument = async (
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> =>
  await globalThis.fetch(input, { ...init, redirect: "manual" });

/** The person's selected Planning Center account, or their first one, as every request picks it. */
const selectedAccountId = async (userId: string): Promise<string> => {
  const { context, headers } = getCurrentAuthEndpointContext();
  const accounts = linkedPlanningCenterAccounts(
    await context.internalAdapter.findAccounts(userId)
  );
  const selected = readCookie(
    { headers: new Headers(headers) },
    PLANNING_CENTER_SELECTED_ACCOUNT_COOKIE
  );
  const account =
    accounts.find((candidate) => candidate.id === selected) ?? accounts.at(0);
  if (account === undefined) {
    throw new Error("No Planning Center account is linked for this user.");
  }
  return account.id;
};

export const assistantSignIn = (publicOrigin: string) => [
  mcp({
    resource: assistantResource(publicOrigin),
    loginPage: ASSISTANT_CONNECT_PATH,
    consentPage: ASSISTANT_CONNECT_PATH,
    scopes: [ASSISTANT_SCOPE, STAY_SIGNED_IN_SCOPE],
    grantTypes: ["authorization_code", "refresh_token"],
    disableJwtPlugin: true,
    postLogin: {
      page: ASSISTANT_CONNECT_PATH,
      shouldRedirect: () => false,
      consentReferenceId: async ({ user }) => await selectedAccountId(user.id),
    },
    // Every person's requests arrive from the assistant's own servers, so a per-IP limit would
    // count them all together. A code or token is 32 random characters and used once.
    rateLimit: { token: false, revoke: false },
  }),
  cimd({
    metadataProfile: "mcp-2026-07-28",
    fetchClientMetadataResource: fetchMetadataDocument,
    isMetadataDocumentUrlAllowed: isAssistantClientId,
  }),
];
