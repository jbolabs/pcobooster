import { createContext } from "react";

import type { WeekPlan } from "@/hooks/use-weeks";

/** The weeks side by side on screen, with every team; none anywhere else or during a review. */
export const ShownWeeksContext = createContext<readonly WeekPlan[]>([]);
