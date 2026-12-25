import { createContext, useContext, useEffect } from "react";

/** How long a change can be taken back, the same as on the web. */
export const UNDO_WINDOW_MS = 8000;

/** A change on screen whose request waits. */
export interface Undoable {
  /** Settles once the change can no longer be taken back. */
  readonly released: Promise<unknown>;
  readonly send: () => void;
  readonly undo: () => void;
}

/** Offers Undo for a change; the request goes out when the offer ends. */
export type OfferUndo = (message: string, change: Undoable) => void;

export const UndoContext = createContext<OfferUndo | null>(null);

export const useOfferUndo = (): OfferUndo => {
  const offer = useContext(UndoContext);
  if (offer === null) {
    throw new Error("useOfferUndo needs an UndoProvider above it");
  }
  return offer;
};

/** Counts floating buttons on screen; each call returns the way to take its own back. */
export const UndoClearanceContext = createContext<(() => () => void) | null>(
  null
);

/** Keeps the Undo bar above the caller's floating buttons while they are on screen. */
export const useUndoClearance = (onScreen: boolean): void => {
  const clear = useContext(UndoClearanceContext);
  useEffect(
    () => (onScreen && clear !== null ? clear() : undefined),
    [clear, onScreen]
  );
};
