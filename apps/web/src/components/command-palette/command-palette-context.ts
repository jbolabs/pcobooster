import { createContext, use } from "react";

interface CommandPaletteContextValue {
  readonly openPalette: () => void;
  readonly openShortcuts: () => void;
}

export const CommandPaletteContext = createContext<CommandPaletteContextValue>({
  openPalette: () => {
    // Outside the app shell there is no palette to open.
  },
  openShortcuts: () => {
    // Outside the app shell there are no shortcuts to list.
  },
});

export const useCommandPalette = (): CommandPaletteContextValue =>
  use(CommandPaletteContext);
