import { resetAnalytics } from "@pcobooster/analytics/client";
import { failureStatus } from "@pcobooster/client/product-client";

import { clearAccountScopedCaches } from "@/lib/account-scoped-caches";
import { authClient } from "@/lib/auth-client";
import { signInPath } from "@/lib/auth-redirect";
import type { SessionEnding } from "@/lib/auth-redirect";

const UNAUTHENTICATED_STATUS = 401;

export interface SessionExpiryDependencies {
  /** Ends the Better Auth session; a failure still continues to sign-in. */
  readonly signOut: () => Promise<void>;
  /** The page the person is on. */
  readonly currentUrl: () => URL;
  /** Loads a page outside the app's router state. */
  readonly assign: (path: string) => void;
}

export type HandleSessionExpiry = (
  error: Error,
  request: "read" | "write"
) => void;

/**
 * Sends the person to sign-in, once, when the API answers 401: their session ended, or
 * Planning Center no longer accepts their connection. The session is ended first, because the
 * sign-in page returns anyone still signed in straight to the app, where the same 401 would
 * repeat. Sign-in says why they are there and returns them to the page they were on. Any other
 * failure stays with the screen that asked.
 */
export const createSessionExpiryHandler = ({
  signOut,
  currentUrl,
  assign,
}: SessionExpiryDependencies): HandleSessionExpiry => {
  let leaving = false;
  let ending: SessionEnding = "signed-out";
  return (error, request) => {
    if (failureStatus(error) !== UNAUTHENTICATED_STATUS) {
      return;
    }
    // A write can fail just after the read that started the way out.
    if (request === "write") {
      ending = "unsaved";
    }
    if (leaving) {
      return;
    }
    const url = currentUrl();
    if (url.pathname === "/auth") {
      return;
    }
    leaving = true;
    void (async () => {
      try {
        await signOut();
      } catch {
        // Sign-in still opens; a session that outlived this is ended by the next 401.
      }
      assign(signInPath(url, ending));
    })();
  };
};

/** The browser's handler, leaving things as a manual sign-out does; none on the server. */
export const browserSessionExpiry = (): HandleSessionExpiry | undefined => {
  if (import.meta.env.SSR) {
    return undefined;
  }
  return createSessionExpiryHandler({
    signOut: async () => {
      resetAnalytics();
      clearAccountScopedCaches();
      await authClient.signOut();
    },
    currentUrl: () => new URL(window.location.href),
    assign: (path) => {
      window.location.assign(path);
    },
  });
};
