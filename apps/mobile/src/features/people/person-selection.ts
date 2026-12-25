import { createContext } from "react";

/** The person shown beside the list, or null when the window has no room for one. */
export const PersonSelection = createContext<{
  readonly selectedId: string | null;
  readonly select: (personId: string) => void;
} | null>(null);
