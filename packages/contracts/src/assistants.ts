/** Where an AI assistant reaches a church's songs and plans: the MCP endpoint, on the web origin. */
export const ASSISTANT_PATH = "/mcp";

/** The page where a person allows an assistant, and later sees or disconnects it. */
export const ASSISTANT_CONNECT_PATH = "/connect";

/** OAuth discovery documents, which RFC 8414 and RFC 9728 fix at the origin's root. */
export const OAUTH_DISCOVERY_PREFIXES = [
  "/.well-known/oauth-authorization-server",
  "/.well-known/oauth-protected-resource",
] as const;

/** Whether a path is one of the OAuth discovery documents, for any resource or issuer path. */
export const isOAuthDiscoveryPath = (pathname: string): boolean =>
  OAUTH_DISCOVERY_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
