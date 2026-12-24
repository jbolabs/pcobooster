import { useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { Dispatch, SetStateAction } from "react";

import { visitTrailOf } from "@/lib/visit-trail";
import type { KeptState } from "@/lib/visit-trail";

/**
 * `useState` that survives leaving the page and coming back to it, with Back or a link up to it.
 * Opening the page afresh starts from `initial`. For what a list shows but its URL leaves out,
 * such as the search text and how many rows are loaded.
 */
export const useKeptState = <Name extends keyof KeptState>(
  name: Name,
  initial: () => KeptState[Name]
): [KeptState[Name], Dispatch<SetStateAction<KeptState[Name]>>] => {
  const visitTrail = visitTrailOf(useRouter().history);
  const [value, setValue] = useState(() => visitTrail.read(name) ?? initial());
  useEffect(() => {
    visitTrail.keep(name, value);
  }, [name, value, visitTrail]);
  return [value, setValue];
};
