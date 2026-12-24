import { useEffect, useState } from "react";

/** Long enough that typing on does not announce every letter. */
const SETTLE_MS = 500;

/**
 * Tells a screen reader that a search found nothing, since focus stays in the search field.
 * Render it with the visible empty state. It mounts empty and fills in, because a live region
 * that arrives with its text is not announced.
 */
export const NoResultsNotice = () => {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSettled(true);
    }, SETTLE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, []);
  return <output className="sr-only">{settled ? "No results" : null}</output>;
};
