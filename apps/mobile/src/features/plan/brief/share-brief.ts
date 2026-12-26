import { File } from "expo-file-system";
import * as Print from "expo-print";

import type { AnchorRect } from "../../../components/share-anchor";
import { sharePreviewFile } from "../../songs/preview-actions";
import { PDF_FILE_TYPE } from "../../songs/preview-file-types";
import { previewFiles } from "../../songs/preview-files";
import type { Brief } from "./brief-page";
import { briefFileName, printBrief } from "./brief-pdf";
import type { PrintedPage } from "./brief-pdf";

/** Half an inch on every side of a Letter page. */
const MARGIN = 36;
const margins = { top: MARGIN, right: MARGIN, bottom: MARGIN, left: MARGIN };

const FOLDER = "plan-brief";

/** Expo writes its own copy under a random name; the brief names people, so none is left behind. */
const print = async (html: string): Promise<PrintedPage> => {
  const { uri, base64, numberOfPages } = await Print.printToFileAsync({
    html,
    margins,
    base64: true,
  });
  new File(uri).delete();
  if (base64 === undefined) {
    throw new Error("The brief printed without its bytes.");
  }
  return { base64, numberOfPages };
};

/**
 * Opens the share sheet with the brief as a PDF. The file is kept with the account's other
 * previews, so signing out removes it. Answers false when this device can't share files.
 */
export const shareBrief = async (
  brief: Brief,
  timeZone: string,
  scope: string,
  anchor: AnchorRect | undefined
): Promise<boolean> => {
  const writer = previewFiles.begin(scope, new AbortController().signal);
  const page = await printBrief(brief, timeZone, print);
  const name = briefFileName(brief);
  const uri = writer.writeBase64(FOLDER, name, page.base64);
  return await sharePreviewFile({ uri, name }, PDF_FILE_TYPE, anchor);
};
