import type { IconSvgElement } from "@hugeicons/react";
import type { RegisterableHotkey } from "@tanstack/react-hotkeys";
import type { ReactNode } from "react";

import type { PageTarget } from "@/lib/page-target";

export interface PaletteEntry {
  readonly id: string;
  readonly icon: IconSvgElement;
  readonly label: ReactNode;
  /** Beside the name: what the plan is about, who wrote the song. */
  readonly detail?: string | null;
  /** At the end of the row: when a plan is. */
  readonly meta?: string;
  readonly binding?: RegisterableHotkey;
  /** The page it opens, loaded early once someone rests on it. */
  readonly target?: PageTarget;
  /** Left out for the plan already on screen, where closing the palette is enough. */
  readonly run?: () => void;
}

export interface PaletteGroup {
  readonly heading: string;
  /** The group's best match; the closest group lists first. */
  readonly score: number;
  readonly entries: readonly PaletteEntry[];
}
