import { useCallback, useSyncExternalStore } from "react";

const getServerSnapshot = () => false;

const mediaByQuery = new Map<string, MediaQueryList>();

/** One live answer per query. React asks on every render, and a long list asks hundreds of times. */
const mediaOf = (query: string): MediaQueryList => {
  const known = mediaByQuery.get(query);
  if (known !== undefined) {
    return known;
  }
  const media = window.matchMedia(query);
  mediaByQuery.set(query, media);
  return media;
};

export const useMediaQuery = (query: string): boolean => {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = mediaOf(query);
      media.addEventListener("change", onChange);
      return () => {
        media.removeEventListener("change", onChange);
      };
    },
    [query]
  );
  const getSnapshot = useCallback(() => mediaOf(query).matches, [query]);
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
};
