import { failureMessage } from "@pcobooster/client/product-client";
import type {
  AssistantConnections,
  ConnectedAssistant,
} from "@pcobooster/contracts/http/assistants";
import { Link } from "@tanstack/react-router";
import { Check, ChevronLeft, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { productClient } from "@/product-client";

const ConnectorAddress = ({ url }: { url: string }) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      toast.error("Couldn’t copy. Select the address and copy it.");
    }
  };
  return (
    <InputGroup>
      <InputGroupInput
        readOnly
        value={url}
        aria-label="Connector address"
        onFocus={(event) => {
          event.currentTarget.select();
        }}
      />
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          size="icon-xs"
          aria-label={copied ? "Copied" : "Copy address"}
          onClick={() => {
            void copy();
          }}
        >
          {copied ? <Check /> : <Copy />}
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
};

const AssistantRow = ({
  assistant,
  onDisconnected,
}: {
  assistant: ConnectedAssistant;
  onDisconnected: () => Promise<void>;
}) => {
  const [pending, setPending] = useState(false);
  const disconnect = async () => {
    setPending(true);
    try {
      await productClient.run((api) =>
        api.assistants.disconnect({ params: { assistantId: assistant.id } })
      );
      await onDisconnected();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? failureMessage(error, "Couldn’t disconnect.")
          : "Couldn’t disconnect."
      );
    }
    setPending(false);
  };
  return (
    <li className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{assistant.name}</p>
        {assistant.organizationName === null ? null : (
          <p className="text-muted-foreground truncate text-xs">
            {assistant.organizationName}
          </p>
        )}
      </div>
      <Button
        variant="ghost"
        size="sm"
        disabled={pending}
        aria-busy={pending}
        aria-label={`Disconnect ${assistant.name}`}
        onClick={() => {
          void disconnect();
        }}
      >
        {pending ? <Spinner data-icon="inline-start" /> : null}
        Disconnect
      </Button>
    </li>
  );
};

/** The address to give an assistant, and the assistants already connected. */
export const ConnectedAssistants = ({
  connections,
  onDisconnected,
}: {
  connections: AssistantConnections;
  onDisconnected: () => Promise<void>;
}) => (
  <div className="flex flex-col gap-3">
    <Link
      to="/services"
      className="text-muted-foreground hover:text-foreground active:text-foreground flex h-9 items-center gap-1 self-start text-sm"
    >
      <ChevronLeft className="size-4" aria-hidden />
      Services
    </Link>
    <Card>
      <CardContent>
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-1.5">
            <h1 className="font-heading text-xl font-semibold tracking-tight">
              AI assistants
            </h1>
            <p className="text-muted-foreground text-pretty">
              Add this address to your assistant as a connector, then ask it
              about your songs and sets.
            </p>
          </div>
          <ConnectorAddress url={connections.url} />
          {connections.connected.length === 0 ? null : (
            <ul className="flex flex-col gap-3" aria-label="Connected">
              {connections.connected.map((assistant) => (
                <AssistantRow
                  key={assistant.id}
                  assistant={assistant}
                  onDisconnected={onDisconnected}
                />
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  </div>
);
