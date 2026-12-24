import { useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth-client";

const REQUEST_FAILED = "This request expired. Start again from your assistant.";

/**
 * Answers the signed request in this page's URL. Better Auth's client then opens the address in
 * the reply; opening it here too would spend the one-time code on an aborted request.
 */
const answerRequest = async (accept: boolean): Promise<void> => {
  const result = await authClient.$fetch("/oauth2/consent", {
    method: "POST",
    body: { accept, oauth_query: window.location.search.slice(1) },
  });
  if (result.error) {
    throw new Error(REQUEST_FAILED);
  }
};

/** An assistant asking to connect: who it is, what it could read, and Allow or Cancel. */
export const AssistantRequest = ({
  name,
  organizationName,
  returnsTo,
}: {
  name: string;
  organizationName: string | null;
  /** Where the browser goes next, which tells a real assistant from a lookalike. */
  returnsTo: string | null;
}) => {
  const [answering, setAnswering] = useState<"allow" | "cancel" | null>(null);
  const [failed, setFailed] = useState(false);

  const answer = async (choice: "allow" | "cancel") => {
    setAnswering(choice);
    setFailed(false);
    try {
      // Keep the pending state until the browser leaves the page.
      await answerRequest(choice === "allow");
    } catch {
      setFailed(true);
      setAnswering(null);
    }
  };

  return (
    <Card>
      <CardContent>
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-1.5 text-center">
            <h1 className="font-heading text-xl font-semibold tracking-tight text-balance">
              Connect {name}
            </h1>
            <p className="text-muted-foreground text-pretty">
              It can read songs and service plans at{" "}
              <span className="text-foreground">
                {organizationName ?? "your church"}
              </span>
              . It can’t see your team or change anything.
            </p>
          </div>

          {failed ? (
            <Alert variant="destructive" aria-live="polite">
              <AlertDescription>{REQUEST_FAILED}</AlertDescription>
            </Alert>
          ) : null}

          <div className="flex flex-col gap-2">
            <Button
              size="lg"
              className="w-full"
              disabled={answering !== null}
              aria-busy={answering === "allow"}
              onClick={() => {
                void answer("allow");
              }}
            >
              {answering === "allow" ? (
                <Spinner data-icon="inline-start" />
              ) : null}
              Allow
            </Button>
            <Button
              size="lg"
              variant="ghost"
              className="w-full"
              disabled={answering !== null}
              aria-busy={answering === "cancel"}
              onClick={() => {
                void answer("cancel");
              }}
            >
              Cancel
            </Button>
          </div>

          {returnsTo === null ? null : (
            <p className="text-muted-foreground text-center text-xs">
              Returns you to {returnsTo}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
};
