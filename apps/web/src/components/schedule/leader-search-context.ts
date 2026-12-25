import { createContext, use } from "react";

import type { PickerSeat } from "@/components/schedule/seat-picker";

/**
 * Opens the dialog that compares who could lead a plan. The app shell owns it, because the row it
 * is opened from goes away as soon as someone takes the seat, before their keys are saved.
 */
export const LeaderSearchContext = createContext<(seat: PickerSeat) => void>(
  () => {
    // Outside the app shell there is no plan to schedule for.
  }
);

export const useLeaderSearch = () => use(LeaderSearchContext);
