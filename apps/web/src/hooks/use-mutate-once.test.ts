// @vitest-environment happy-dom
import {
  QueryClient,
  QueryClientProvider,
  useMutation,
} from "@tanstack/react-query";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { useMutateOnce } from "@/hooks/use-mutate-once";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const renderSender = async (send: (title: string) => Promise<void>) => {
  const Sender = () => {
    const sendOnce = useMutateOnce(useMutation({ mutationFn: send }));
    return ["First", "Second"].map((title) =>
      createElement("button", {
        key: title,
        id: title,
        type: "button",
        onClick: () => {
          sendOnce(title);
        },
      })
    );
  };
  const container = document.createElement("div");
  await act(async () => {
    await Promise.resolve();
    createRoot(container).render(
      createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        createElement(Sender)
      )
    );
  });
  return (title: string) => {
    container.querySelector<HTMLButtonElement>(`#${title}`)?.click();
  };
};

describe(useMutateOnce, () => {
  it.each([
    [
      "saved",
      async () => {
        await Promise.resolve();
      },
    ],
    [
      "failed",
      async () => {
        await Promise.reject(new Error("offline"));
      },
    ],
  ])(
    "sends a double press once, then sends again once it has %s",
    async (_, settle) => {
      const sent: string[] = [];
      const press = await renderSender(async (title) => {
        sent.push(title);
        await settle();
      });

      await act(async () => {
        press("First");
        press("First");
        await vi.waitFor(() => {
          expect(sent).toStrictEqual(["First"]);
        });
      });
      await act(async () => {
        press("Second");
        await Promise.resolve();
      });

      expect(sent).toStrictEqual(["First", "Second"]);
    }
  );
});
