import { safeFileName } from "../../songs/previews";
import type { Brief } from "./brief-page";
import { briefPageHtml } from "./brief-page";

/**
 * Body text sizes to try in points, largest first. A brief is one page, but text smaller than the last
 * can't be read at a music stand, so a very long plan runs onto a second page instead.
 */
const FONT_SIZES = [11, 10, 9] as const;

/** iOS prints a web page at 80%, measured from the fonts in a printed brief. */
const IOS_PRINT_SCALE = 0.8;

export interface PrintedPage {
  readonly base64: string;
  readonly numberOfPages: number;
}

/** "Rooted, Sun, Dec 28 brief.pdf", which names the plan in Messages, Mail, and Files. */
export const briefFileName = (brief: Brief): string => {
  const [date = ""] = brief.detail.split(" · ");
  return safeFileName(
    `${[brief.title, date].filter((part) => part !== "").join(", ")} brief.pdf`,
    "Brief.pdf"
  );
};

/** Prints the brief at the largest text size that keeps it on one page. */
export const printBrief = async (
  brief: Brief,
  timeZone: string,
  print: (html: string) => Promise<PrintedPage>
): Promise<PrintedPage> => {
  const [largest, ...smaller] = FONT_SIZES;
  let page = await print(
    briefPageHtml(brief, timeZone, largest / IOS_PRINT_SCALE)
  );
  for (const fontSize of smaller) {
    if (page.numberOfPages <= 1) {
      break;
    }
    // Each size depends on whether the one before it fit.
    // oxlint-disable-next-line no-await-in-loop
    page = await print(
      briefPageHtml(brief, timeZone, fontSize / IOS_PRINT_SCALE)
    );
  }
  return page;
};
