const LOOPBACK_HOSTNAMES: ReadonlySet<string> = new Set([
  "localhost",
  "127.0.0.1",
  "[::1]",
]);

/** Where allowing an assistant sends the person next, in words they can check. */
export const returnHostLabel = (
  redirectUri: string | undefined
): string | null => {
  if (redirectUri === undefined || !URL.canParse(redirectUri)) {
    return null;
  }
  const { host, hostname } = new URL(redirectUri);
  if (LOOPBACK_HOSTNAMES.has(hostname)) {
    return "an app on this computer";
  }
  return host === "" ? null : host;
};
