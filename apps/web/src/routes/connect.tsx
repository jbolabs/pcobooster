import {
  createFileRoute,
  isRedirect,
  redirect,
  useRouter,
} from "@tanstack/react-router";

import { AssistantRequest } from "@/components/connect/assistant-request";
import { ConnectedAssistants } from "@/components/connect/connected-assistants";
import { returnHostLabel } from "@/lib/assistant-request";
import { featureGuard } from "@/lib/features";
import { pageTitle } from "@/lib/page-title";
import { connectSearchSchema } from "@/lib/route-search";
import { getAssistantConnections } from "@/server/assistants.functions";

const ConnectPage = () => {
  const router = useRouter();
  const connections = Route.useLoaderData();
  const { redirect_uri: redirectUri } = Route.useSearch();
  return (
    <main className="auth-backdrop pt-safe pb-safe flex min-h-svh items-center justify-center px-4">
      <div className="w-full max-w-sm py-12">
        {connections.requesting === null ? (
          <ConnectedAssistants
            connections={connections}
            onDisconnected={async () => {
              await router.invalidate();
            }}
          />
        ) : (
          <AssistantRequest
            name={connections.requesting.name}
            organizationName={connections.organizationName}
            returnsTo={returnHostLabel(redirectUri)}
          />
        )}
      </div>
    </main>
  );
};

/**
 * Where a person allows an AI assistant to read their songs and plans (it arrives here from the
 * assistant with a signed request in the query), and where they later see or disconnect it.
 */
export const Route = createFileRoute("/connect")({
  validateSearch: connectSearchSchema,
  loaderDeps: ({ search }) => ({ clientId: search.client_id }),
  beforeLoad: featureGuard("assistant"),
  loader: async ({ deps, location }) => {
    try {
      return await getAssistantConnections({ data: deps });
    } catch (error) {
      if (isRedirect(error)) {
        // An expired session signs in again and comes back to the same request.
        redirect({ to: "/auth", search: { next: location.href }, throw: true });
      }
      throw error;
    }
  },
  head: () => ({
    meta: [
      { title: pageTitle("AI assistants") },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  // Another site must not be able to frame the Allow button.
  headers: () => ({
    "Cache-Control": "private, no-store",
    "Content-Security-Policy": "frame-ancestors 'none'",
    "X-Frame-Options": "DENY",
  }),
  component: ConnectPage,
});
