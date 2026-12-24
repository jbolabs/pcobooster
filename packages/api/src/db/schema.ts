import type { JsonObject } from "@pcobooster/planning-center-models/json";
import { desc, sql } from "drizzle-orm";
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const user = sqliteTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    emailVerified: integer("emailVerified", { mode: "boolean" }).notNull(),
    image: text("image"),
    createdAt: integer("createdAt", { mode: "timestamp_ms" })
      .default(
        sql`(cast((julianday('now') - 2440587.5) * 86400000 as integer))`
      )
      .notNull(),
    updatedAt: integer("updatedAt", { mode: "timestamp_ms" })
      .default(
        sql`(cast((julianday('now') - 2440587.5) * 86400000 as integer))`
      )
      .notNull(),
  },
  // Named indexes rather than `.unique()`, which drizzle-kit v1 renders as inline constraints and
  // would rebuild the table to add.
  (table) => [uniqueIndex("user_email_unique").on(table.email)]
);

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: integer("expiresAt", { mode: "timestamp_ms" }).notNull(),
    token: text("token").notNull(),
    createdAt: integer("createdAt", { mode: "timestamp_ms" })
      .default(
        sql`(cast((julianday('now') - 2440587.5) * 86400000 as integer))`
      )
      .notNull(),
    updatedAt: integer("updatedAt", { mode: "timestamp_ms" }).notNull(),
    ipAddress: text("ipAddress"),
    userAgent: text("userAgent"),
    userId: text("userId")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [
    uniqueIndex("session_token_unique").on(table.token),
    index("session_userId_idx").on(table.userId),
  ]
);

export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("accountId").notNull(),
    providerId: text("providerId").notNull(),
    userId: text("userId")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("accessToken"),
    refreshToken: text("refreshToken"),
    idToken: text("idToken"),
    accessTokenExpiresAt: integer("accessTokenExpiresAt", {
      mode: "timestamp_ms",
    }),
    refreshTokenExpiresAt: integer("refreshTokenExpiresAt", {
      mode: "timestamp_ms",
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: integer("createdAt", { mode: "timestamp_ms" })
      .default(
        sql`(cast((julianday('now') - 2440587.5) * 86400000 as integer))`
      )
      .notNull(),
    updatedAt: integer("updatedAt", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("account_userId_idx").on(table.userId)]
);

export const verification = sqliteTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: integer("expiresAt", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("createdAt", { mode: "timestamp_ms" })
      .default(
        sql`(cast((julianday('now') - 2440587.5) * 86400000 as integer))`
      )
      .notNull(),
    updatedAt: integer("updatedAt", { mode: "timestamp_ms" })
      .default(
        sql`(cast((julianday('now') - 2440587.5) * 86400000 as integer))`
      )
      .notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)]
);

export const activityEvents = sqliteTable(
  "activity_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(
        sql`(cast((julianday('now') - 2440587.5) * 86400000 as integer))`
      )
      .notNull(),
    eventType: text("event_type").notNull(),
    actorUserId: text("actor_user_id"),
    actorAccountId: text("actor_account_id"),
    requestId: text("request_id"),
    path: text("path"),
    method: text("method"),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    success: integer("success", { mode: "boolean" }),
    statusCode: integer("status_code"),
    errorCode: text("error_code"),
    serviceTypeId: text("service_type_id"),
    personId: text("person_id"),
    planId: text("plan_id"),
    teamId: text("team_id"),
    positionId: text("position_id"),
    metadata: text("metadata", { mode: "json" })
      .$type<JsonObject>()
      .default({})
      .notNull(),
  },
  (table) => [
    index("activity_events_created_at_idx").on(desc(table.createdAt)),
    index("activity_events_type_created_at_idx").on(
      table.eventType,
      desc(table.createdAt)
    ),
    index("activity_events_actor_user_created_at_idx").on(
      table.actorUserId,
      desc(table.createdAt)
    ),
  ]
);

/** Messages users send from the in-app feedback button. */
export const feedback = sqliteTable(
  "feedback",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(
        sql`(cast((julianday('now') - 2440587.5) * 86400000 as integer))`
      )
      .notNull(),
    userId: text("user_id").notNull(),
    message: text("message").notNull(),
    path: text("path").notNull(),
    postHogSessionId: text("posthog_session_id"),
    userAgent: text("user_agent"),
  },
  (table) => [index("feedback_created_at_idx").on(desc(table.createdAt))]
);

/**
 * Feedback that has, or is getting, an issue on the public repository. The row is written before
 * the issue is opened, so an interrupted run can never publish the same feedback twice.
 */
export const feedbackIssues = sqliteTable("feedback_issues", {
  /** `app:<feedback id>`, `testflight-screenshot:<id>`, or `testflight-crash:<id>`. */
  feedbackKey: text("feedback_key").primaryKey(),
  /** Null while the issue is being opened, or if GitHub never confirmed it. */
  issueUrl: text("issue_url"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

export const planningCenterAccountIdentities = sqliteTable(
  "planning_center_account_identities",
  {
    accountId: text("account_id")
      .primaryKey()
      .references(() => account.id, { onDelete: "cascade" }),
    providerAccountId: text("provider_account_id").notNull(),
    planningCenterUserId: text("planning_center_user_id"),
    name: text("name"),
    email: text("email"),
    organizationId: text("organization_id"),
    organizationName: text("organization_name"),
    fetchedAt: integer("fetched_at", { mode: "timestamp_ms" })
      .default(
        sql`(cast((julianday('now') - 2440587.5) * 86400000 as integer))`
      )
      .notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(
        sql`(cast((julianday('now') - 2440587.5) * 86400000 as integer))`
      )
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(
        sql`(cast((julianday('now') - 2440587.5) * 86400000 as integer))`
      )
      .notNull(),
  },
  (table) => [
    index("planning_center_account_identities_org_idx").on(
      table.organizationId
    ),
  ]
);

/** Changes the shared catalog key after song creation, across every API Worker. */
export const songCatalogRevision = sqliteTable("song_catalog_revision", {
  scope: text("scope").primaryKey(),
  revision: integer("revision").notNull().default(0),
});

/**
 * PostHog erasure owed to deleted accounts, written in the same D1 batch that deletes the
 * account (`modules/account-deletion`). The processor (`analytics-erasure.ts`) asks PostHog to
 * delete the person, their events, and their recordings twice: after a grace period for captures
 * already in flight, then once more to catch late arrivals. `distinct_id` (the deleted user's
 * id) is cleared after the last pass; the row stays as a receipt with no personal data.
 */
export const analyticsErasureRequests = sqliteTable(
  "analytics_erasure_requests",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    distinctId: text("distinct_id"),
    requestedAt: integer("requested_at", { mode: "timestamp_ms" }).notNull(),
    /** When the next pass is due; null once every pass is done. */
    nextAttemptAt: integer("next_attempt_at", { mode: "timestamp_ms" }),
    passesCompleted: integer("passes_completed").notNull().default(0),
    /** Failed tries since the last completed pass, for backoff. */
    failedAttempts: integer("failed_attempts").notNull().default(0),
    /** The last failure's category (an HTTP status or `network`), never a response body. */
    lastError: text("last_error"),
    completedAt: integer("completed_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    index("analytics_erasure_requests_due_idx").on(table.nextAttemptAt),
  ]
);

/**
 * The OAuth provider an AI assistant signs in through (`auth/assistant-sign-in.ts`). Better Auth's
 * `mcp` plugin owns every column; arrays and objects are JSON text. Tokens are stored hashed.
 *
 * `oauthClient` is an assistant app (Claude, ChatGPT), read from the metadata document at its
 * `clientId`. `oauthResource` is the one thing tokens are for, this stage's `/mcp`.
 */
export const oauthClient = sqliteTable(
  "oauthClient",
  {
    id: text("id").primaryKey(),
    clientId: text("clientId").notNull(),
    clientSecret: text("clientSecret"),
    clientDiscoveryId: text("clientDiscoveryId"),
    disabled: integer("disabled", { mode: "boolean" }).default(false),
    skipConsent: integer("skipConsent", { mode: "boolean" }),
    enableEndSession: integer("enableEndSession", { mode: "boolean" }),
    subjectType: text("subjectType"),
    scopes: text("scopes"),
    clientCredentialsScopes: text("clientCredentialsScopes"),
    userId: text("userId").references(() => user.id, { onDelete: "cascade" }),
    createdAt: integer("createdAt", { mode: "timestamp_ms" }),
    updatedAt: integer("updatedAt", { mode: "timestamp_ms" }),
    name: text("name"),
    uri: text("uri"),
    icon: text("icon"),
    contacts: text("contacts"),
    tos: text("tos"),
    policy: text("policy"),
    softwareId: text("softwareId"),
    softwareVersion: text("softwareVersion"),
    softwareStatement: text("softwareStatement"),
    redirectUris: text("redirectUris").notNull(),
    postLogoutRedirectUris: text("postLogoutRedirectUris"),
    backchannelLogoutUri: text("backchannelLogoutUri"),
    backchannelLogoutSessionRequired: integer(
      "backchannelLogoutSessionRequired",
      { mode: "boolean" }
    ),
    tokenEndpointAuthMethod: text("tokenEndpointAuthMethod"),
    applicationType: text("applicationType"),
    jwks: text("jwks"),
    jwksUri: text("jwksUri"),
    grantTypes: text("grantTypes"),
    responseTypes: text("responseTypes"),
    requirePKCE: integer("requirePKCE", { mode: "boolean" }),
    dpopBoundAccessTokens: integer("dpopBoundAccessTokens", {
      mode: "boolean",
    }).default(false),
    referenceId: text("referenceId"),
    metadata: text("metadata"),
  },
  (table) => [
    uniqueIndex("oauthClient_clientId_unique").on(table.clientId),
    index("oauthClient_userId_idx").on(table.userId),
  ]
);

export const oauthResource = sqliteTable(
  "oauthResource",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    name: text("name").notNull(),
    accessTokenTtl: integer("accessTokenTtl"),
    refreshTokenTtl: integer("refreshTokenTtl"),
    signingAlgorithm: text("signingAlgorithm"),
    signingKeyId: text("signingKeyId"),
    allowedScopes: text("allowedScopes"),
    customClaims: text("customClaims"),
    dpopBoundAccessTokensRequired: integer("dpopBoundAccessTokensRequired", {
      mode: "boolean",
    }).default(false),
    disabled: integer("disabled", { mode: "boolean" }).default(false),
    createdAt: integer("createdAt", { mode: "timestamp_ms" }),
    updatedAt: integer("updatedAt", { mode: "timestamp_ms" }),
    policyVersion: integer("policyVersion").default(1),
    metadata: text("metadata"),
  },
  (table) => [
    uniqueIndex("oauthResource_identifier_unique").on(table.identifier),
  ]
);

export const oauthClientResource = sqliteTable(
  "oauthClientResource",
  {
    id: text("id").primaryKey(),
    clientId: text("clientId")
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: "cascade" }),
    resourceId: text("resourceId")
      .notNull()
      .references(() => oauthResource.identifier, { onDelete: "cascade" }),
    metadata: text("metadata"),
    createdAt: integer("createdAt", { mode: "timestamp_ms" }),
  },
  (table) => [
    index("oauthClientResource_clientId_idx").on(table.clientId),
    index("oauthClientResource_resourceId_idx").on(table.resourceId),
  ]
);

export const oauthRefreshToken = sqliteTable(
  "oauthRefreshToken",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull(),
    clientId: text("clientId")
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: "cascade" }),
    sessionId: text("sessionId").references(() => session.id, {
      onDelete: "set null",
    }),
    userId: text("userId")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** The linked Planning Center account (`account.id`) the person chose to share. */
    referenceId: text("referenceId"),
    authorizationCodeId: text("authorizationCodeId"),
    resources: text("resources"),
    requestedUserInfoClaims: text("requestedUserInfoClaims"),
    expiresAt: integer("expiresAt", { mode: "timestamp_ms" }),
    createdAt: integer("createdAt", { mode: "timestamp_ms" }),
    revoked: integer("revoked", { mode: "timestamp_ms" }),
    rotatedAt: integer("rotatedAt", { mode: "timestamp_ms" }),
    rotationReplayResponse: text("rotationReplayResponse"),
    rotationReplayExpiresAt: integer("rotationReplayExpiresAt", {
      mode: "timestamp_ms",
    }),
    authTime: integer("authTime", { mode: "timestamp_ms" }),
    confirmation: text("confirmation"),
    scopes: text("scopes").notNull(),
  },
  (table) => [
    uniqueIndex("oauthRefreshToken_token_unique").on(table.token),
    index("oauthRefreshToken_clientId_idx").on(table.clientId),
    index("oauthRefreshToken_sessionId_idx").on(table.sessionId),
    index("oauthRefreshToken_userId_idx").on(table.userId),
    index("oauthRefreshToken_authorizationCodeId_idx").on(
      table.authorizationCodeId
    ),
  ]
);

export const oauthAccessToken = sqliteTable(
  "oauthAccessToken",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull(),
    clientId: text("clientId")
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: "cascade" }),
    sessionId: text("sessionId").references(() => session.id, {
      onDelete: "set null",
    }),
    userId: text("userId").references(() => user.id, { onDelete: "cascade" }),
    /** The linked Planning Center account (`account.id`) the token reads as. */
    referenceId: text("referenceId"),
    authorizationCodeId: text("authorizationCodeId"),
    resources: text("resources"),
    requestedUserInfoClaims: text("requestedUserInfoClaims"),
    refreshId: text("refreshId").references(() => oauthRefreshToken.id, {
      onDelete: "cascade",
    }),
    expiresAt: integer("expiresAt", { mode: "timestamp_ms" }),
    createdAt: integer("createdAt", { mode: "timestamp_ms" }),
    revoked: integer("revoked", { mode: "timestamp_ms" }),
    confirmation: text("confirmation"),
    scopes: text("scopes").notNull(),
  },
  (table) => [
    uniqueIndex("oauthAccessToken_token_unique").on(table.token),
    index("oauthAccessToken_clientId_idx").on(table.clientId),
    index("oauthAccessToken_sessionId_idx").on(table.sessionId),
    index("oauthAccessToken_userId_idx").on(table.userId),
    index("oauthAccessToken_authorizationCodeId_idx").on(
      table.authorizationCodeId
    ),
    index("oauthAccessToken_refreshId_idx").on(table.refreshId),
  ]
);

/** One row per assistant a person allowed, per Planning Center account they allowed it for. */
export const oauthConsent = sqliteTable(
  "oauthConsent",
  {
    id: text("id").primaryKey(),
    clientId: text("clientId")
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: "cascade" }),
    userId: text("userId").references(() => user.id, { onDelete: "cascade" }),
    referenceId: text("referenceId"),
    resources: text("resources"),
    requestedUserInfoClaims: text("requestedUserInfoClaims"),
    scopes: text("scopes").notNull(),
    createdAt: integer("createdAt", { mode: "timestamp_ms" }),
    updatedAt: integer("updatedAt", { mode: "timestamp_ms" }),
  },
  (table) => [
    index("oauthConsent_clientId_idx").on(table.clientId),
    index("oauthConsent_userId_idx").on(table.userId),
  ]
);

/** Single-use ids of signed client assertions, kept until they expire. */
export const oauthClientAssertion = sqliteTable("oauthClientAssertion", {
  id: text("id").primaryKey(),
  expiresAt: integer("expiresAt", { mode: "timestamp_ms" }).notNull(),
});
