/** The assistants a person allowed, in D1: who may read what, and ending it. */
import type { Db } from "@pcobooster/api/db/client";
import {
  oauthAccessToken,
  oauthClient,
  oauthConsent,
  oauthRefreshToken,
  planningCenterAccountIdentities,
} from "@pcobooster/api/db/schema";
import type { ConnectedAssistant } from "@pcobooster/contracts/http/assistants";
import { and, asc, eq, gt, isNull } from "drizzle-orm";

/** What a valid token lets an assistant do: read as this person's one Planning Center account. */
export interface AssistantGrant {
  readonly userId: string;
  /** The linked account's row id (`account.id`). */
  readonly accountId: string;
  readonly clientId: string;
}

const UNNAMED_ASSISTANT = "An assistant";

/** Better Auth stores tokens as the unpadded base64url SHA-256 of what it handed out. */
const storedToken = async (token: string): Promise<string> => {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token)
  );
  return btoa(String.fromCodePoint(...new Uint8Array(digest)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
};

/** Better Auth stores string arrays as JSON text on SQLite. */
const listIncludes = (stored: string | null, value: string): boolean => {
  const parsed: unknown = stored === null ? null : JSON.parse(stored);
  return Array.isArray(parsed) && parsed.includes(value);
};

/**
 * The grant behind an access token, or null. The token has to be unexpired, unrevoked, issued for
 * this resource with this scope, and still allowed: the person's consent is read on every call,
 * so ending it ends the access at once. A token bound to a client key (DPoP) is refused, because
 * nothing here checks the proof that comes with it.
 */
export const readAssistantGrant = async (
  database: Db,
  token: string,
  needed: { readonly resource: string; readonly scope: string },
  now: Date
): Promise<AssistantGrant | null> => {
  const [row] = await database
    .select({
      userId: oauthAccessToken.userId,
      accountId: oauthAccessToken.referenceId,
      clientId: oauthAccessToken.clientId,
      resources: oauthAccessToken.resources,
      scopes: oauthAccessToken.scopes,
      disabled: oauthClient.disabled,
    })
    .from(oauthAccessToken)
    .innerJoin(
      oauthConsent,
      and(
        eq(oauthConsent.clientId, oauthAccessToken.clientId),
        eq(oauthConsent.userId, oauthAccessToken.userId),
        eq(oauthConsent.referenceId, oauthAccessToken.referenceId)
      )
    )
    .innerJoin(oauthClient, eq(oauthClient.clientId, oauthAccessToken.clientId))
    .where(
      and(
        eq(oauthAccessToken.token, await storedToken(token)),
        gt(oauthAccessToken.expiresAt, now),
        isNull(oauthAccessToken.revoked),
        isNull(oauthAccessToken.confirmation)
      )
    )
    .limit(1);
  if (
    row === undefined ||
    row.userId === null ||
    row.accountId === null ||
    row.disabled === true ||
    !listIncludes(row.resources, needed.resource) ||
    !listIncludes(row.scopes, needed.scope)
  ) {
    return null;
  }
  return {
    userId: row.userId,
    accountId: row.accountId,
    clientId: row.clientId,
  };
};

export const listConnectedAssistants = async (
  database: Db,
  userId: string
): Promise<ConnectedAssistant[]> => {
  const rows = await database
    .select({
      id: oauthConsent.id,
      name: oauthClient.name,
      organizationName: planningCenterAccountIdentities.organizationName,
    })
    .from(oauthConsent)
    .innerJoin(oauthClient, eq(oauthClient.clientId, oauthConsent.clientId))
    .leftJoin(
      planningCenterAccountIdentities,
      eq(planningCenterAccountIdentities.accountId, oauthConsent.referenceId)
    )
    .where(eq(oauthConsent.userId, userId))
    .orderBy(asc(oauthConsent.createdAt));
  return rows.map((row) => ({ ...row, name: row.name ?? UNNAMED_ASSISTANT }));
};

/** The name in an assistant's metadata document, once it has asked to connect. */
export const readAssistantName = async (
  database: Db,
  clientId: string
): Promise<string | null> => {
  const [row] = await database
    .select({ name: oauthClient.name })
    .from(oauthClient)
    .where(eq(oauthClient.clientId, clientId))
    .limit(1);
  return row === undefined ? null : (row.name ?? UNNAMED_ASSISTANT);
};

/** Ends one of this person's connections and every token it holds; false when there is none. */
export const endAssistantConnection = async (
  database: Db,
  userId: string,
  connectionId: string
): Promise<boolean> => {
  const [connection] = await database
    .select()
    .from(oauthConsent)
    .where(
      and(eq(oauthConsent.id, connectionId), eq(oauthConsent.userId, userId))
    )
    .limit(1);
  if (connection === undefined) {
    return false;
  }
  const { clientId, referenceId } = connection;
  await database.batch([
    database
      .delete(oauthAccessToken)
      .where(
        and(
          eq(oauthAccessToken.userId, userId),
          eq(oauthAccessToken.clientId, clientId),
          eq(oauthAccessToken.referenceId, referenceId ?? "")
        )
      ),
    database
      .delete(oauthRefreshToken)
      .where(
        and(
          eq(oauthRefreshToken.userId, userId),
          eq(oauthRefreshToken.clientId, clientId),
          eq(oauthRefreshToken.referenceId, referenceId ?? "")
        )
      ),
    database.delete(oauthConsent).where(eq(oauthConsent.id, connectionId)),
  ]);
  return true;
};
