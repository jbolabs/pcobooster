/** The AI assistants (Claude, ChatGPT) a person lets read their church's songs and plans. */
import { read, write } from "@pcobooster/contracts/http/endpoint";
import { plainGroup } from "@pcobooster/contracts/http/group";
import { mutableArray, requiredId } from "@pcobooster/contracts/http/schema";
import { Schema } from "effect";

export const connectedAssistantSchema = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  /** The Planning Center organization it reads; null when its name was never recorded. */
  organizationName: Schema.NullOr(Schema.String),
});

export const assistantConnectionsSchema = Schema.Struct({
  /** What the person gives their assistant to connect. */
  url: Schema.String,
  /** The Planning Center organization a new connection would read. */
  organizationName: Schema.NullOr(Schema.String),
  /** The assistant asking to connect, when `clientId` names one that has. */
  requesting: Schema.NullOr(Schema.Struct({ name: Schema.String })),
  connected: mutableArray(connectedAssistantSchema),
});

export const assistantsListInputSchema = Schema.Struct({
  /** An assistant part-way through connecting, whose name the page shows. */
  clientId: Schema.optional(requiredId),
});

export const assistantsDisconnectInputSchema = Schema.Struct({
  assistantId: requiredId,
});

export const assistants = plainGroup(
  "assistants",
  read("list", "/assistants", {
    query: assistantsListInputSchema.fields,
    success: assistantConnectionsSchema,
  }),
  /** Ends one connection and its tokens; the assistant's next call is refused. */
  write.delete("disconnect", "/assistants/:assistantId", {
    params: assistantsDisconnectInputSchema.fields,
    success: Schema.Struct({ disconnected: Schema.Literal(true) }),
  })
);

export type ConnectedAssistant = typeof connectedAssistantSchema.Type;
export type AssistantConnections = typeof assistantConnectionsSchema.Type;
export type AssistantsListInput = typeof assistantsListInputSchema.Type;
export type AssistantsDisconnectInput =
  typeof assistantsDisconnectInputSchema.Type;
