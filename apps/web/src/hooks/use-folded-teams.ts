import { Schema } from "effect";
import { useMemo } from "react";

import { useBrowserStorage } from "@/hooks/use-browser-storage";
import { readBrowserStorage } from "@/lib/browser-storage";
import { storedJson } from "@/lib/stored-json";

const STORAGE_KEY = "weeks-folded-teams";
const stored = storedJson(Schema.Array(Schema.String));

const foldedIn = (raw: string | null): ReadonlySet<string> =>
  new Set(stored.parse(raw));

/** The teams folded to one line in Weeks, kept in this browser. */
export const useFoldedTeams = () => {
  const [raw, setRaw] = useBrowserStorage(STORAGE_KEY);
  const foldedIds = useMemo(() => foldedIn(raw), [raw]);
  const setFolded = (teamId: string, folded: boolean) => {
    const others = [...foldedIn(readBrowserStorage(STORAGE_KEY))].filter(
      (id) => id !== teamId
    );
    setRaw(stored.stringify(folded ? [...others, teamId] : others) ?? null);
  };
  return { foldedIds, setFolded };
};
