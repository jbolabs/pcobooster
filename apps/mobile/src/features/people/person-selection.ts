import { useRouter } from "expo-router";
import { createContext, use } from "react";

import { peopleDestinations } from "./routes";

/** The person shown beside the list, or null when the window has no room for one. */
export const PersonSelection = createContext<{
  readonly selectedId: string | null;
  readonly select: (personId: string) => void;
} | null>(null);

/** Shows someone beside the list where there is room, otherwise opens their page. */
export const useOpenPerson = () => {
  const router = useRouter();
  const selection = use(PersonSelection);
  return {
    selectedId: selection?.selectedId ?? null,
    open: (personId: string) => {
      if (selection === null) {
        router.push(peopleDestinations.person(personId));
      } else {
        selection.select(personId);
      }
    },
  };
};
