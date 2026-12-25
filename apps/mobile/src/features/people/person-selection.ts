import { useRouter } from "expo-router";
import { createContext, use } from "react";

import { peopleDestinations } from "./routes";

/** The person last opened from the list, and whether the window has room to show them beside it. */
export const PersonSelection = createContext<{
  readonly beside: boolean;
  readonly personId: string | null;
  readonly select: (personId: string) => void;
} | null>(null);

/**
 * Shows someone beside the list where there is room, otherwise opens their page. The list
 * remembers them either way, so widening the window shows the person last opened.
 */
export const useOpenPerson = () => {
  const router = useRouter();
  const selection = use(PersonSelection);
  const beside = selection?.beside ?? false;
  return {
    /** The person shown beside the list, or null when they aren't. */
    selectedId: beside ? (selection?.personId ?? null) : null,
    open: (personId: string) => {
      selection?.select(personId);
      if (!beside) {
        router.push(peopleDestinations.person(personId));
      }
    },
  };
};
