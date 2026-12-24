import { useMediaQuery } from "@/hooks/use-media-query";

/**
 * The phone layout: a narrow screen, or a phone held sideways. The `max-md` variant in
 * `globals.css` is the same rule for styles.
 */
export const PHONE_LAYOUT_QUERY =
  "(width < 48rem) or ((width < 64rem) and (height < 30rem))";

export const useIsMobile = (): boolean => useMediaQuery(PHONE_LAYOUT_QUERY);
