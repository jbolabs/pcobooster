import { createContext } from "react";

/** How the list opens a person: beside it when the window has room, else on a full screen. */
export const PersonSelection = createContext<{
  /** The person shown beside the list, or null when the window has no room for one. */
  readonly selectedId: string | null;
  readonly open: (personId: string) => void;
} | null>(null);
