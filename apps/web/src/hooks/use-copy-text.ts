import { useEffect, useState } from "react";
import { toast } from "sonner";

const COPIED_LABEL_MS = 2000;

const scheduleReset = (reset: () => void): (() => void) => {
  const timeout = window.setTimeout(reset, COPIED_LABEL_MS);
  return () => {
    window.clearTimeout(timeout);
  };
};

/** Copies text on a press and says so for a moment; `blockedMessage` shows when the browser refuses. */
export const useCopyText = (blockedMessage: string) => {
  const [copied, setCopied] = useState(false);
  useEffect(
    () =>
      copied
        ? scheduleReset(() => {
            setCopied(false);
          })
        : undefined,
    [copied]
  );
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      toast.error(blockedMessage);
    }
  };
  return { copied, copy };
};
