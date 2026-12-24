import {
  disconnectAssistant,
  listAssistants,
} from "@pcobooster/api/application/assistant-connections";
import { ProductApi } from "@pcobooster/contracts/http/api";
import { HttpApiBuilder } from "effect/http-api";

export const AssistantHandlers = HttpApiBuilder.group(
  ProductApi,
  "assistants",
  (handlers) =>
    handlers
      .handle("list", ({ query }) => listAssistants(query))
      .handle("disconnect", ({ params }) => disconnectAssistant(params))
);
