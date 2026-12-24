import { createContext, use, useMemo, useState } from "react";
import type { ReactNode } from "react";

interface PersonHighlight {
  personId: string | null;
  highlight: (personId: string | null) => void;
}

const PersonHighlightContext = createContext<PersonHighlight>({
  personId: null,
  highlight: () => {
    // Nothing to light up outside a provider.
  },
});

/** Pointing at a person inside this lights up everywhere else they appear. */
export const PersonHighlightProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const [personId, setPersonId] = useState<string | null>(null);
  const value = useMemo(
    () => ({ personId, highlight: setPersonId }),
    [personId]
  );
  return (
    <PersonHighlightContext value={value}>{children}</PersonHighlightContext>
  );
};

/** Whether this person is the one pointed at, and the props for a row that shows them. */
export const usePersonHighlight = (personId: string | null) => {
  const { personId: current, highlight } = use(PersonHighlightContext);
  const start = () => {
    highlight(personId);
  };
  const stop = () => {
    highlight(null);
  };
  return {
    isHighlighted: personId !== null && personId === current,
    highlightProps: {
      onPointerEnter: start,
      onPointerLeave: stop,
      onFocus: start,
      onBlur: stop,
    },
  };
};
