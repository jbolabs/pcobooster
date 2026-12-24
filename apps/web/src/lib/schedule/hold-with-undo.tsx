import type { ReactNode } from "react";
import { toast } from "sonner";

import {
  holdRemoval,
  REMOVAL_UNDO_WINDOW_MS,
} from "@/lib/schedule/held-removals";

/**
 * Runs `remove` with a toast that can still undo it. `remove` takes the thing off screen, then
 * waits on `undone` before writing. Does nothing if this removal is already held.
 */
export const holdWithUndo = (
  id: string,
  message: ReactNode,
  remove: (undone: Promise<boolean>) => Promise<void>
) => {
  const toastId = `undo:${id}`;
  const end = holdRemoval(id, async (undone) => {
    const closeUndo = async () => {
      await undone;
      toast.dismiss(toastId);
    };
    void closeUndo();
    await remove(undone);
  });
  if (end === null) {
    return;
  }
  toast(message, {
    id: toastId,
    duration: REMOVAL_UNDO_WINDOW_MS,
    action: {
      label: "Undo",
      onClick: () => {
        end(true);
      },
    },
  });
};
