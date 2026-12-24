import { createContext, use } from "react";

interface CommandPaletteContextValue {
  readonly openPalette: () => void;
  readonly openShortcuts: () => void;
  readonly openNewPlan: () => void;
}

export const CommandPaletteContext = createContext<CommandPaletteContextValue>({
  openPalette: () => {
    // Outside the app shell there is no palette to open.
  },
  openShortcuts: () => {
    // Outside the app shell there are no shortcuts to list.
  },
  openNewPlan: () => {
    // Outside the app shell there is no church to plan for.
  },
});

export const useCommandPalette = (): CommandPaletteContextValue =>
  use(CommandPaletteContext);
