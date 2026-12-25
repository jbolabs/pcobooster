/** Reads for details that are nice to know, sent only while nobody waits on anything else. */
import { failureStatus } from "@pcobooster/client/product-client";
import { createQuietReads } from "@pcobooster/client/quiet-reads";

import { requestScheduler } from "@/lib/request-priority";

const FORBIDDEN_STATUS = 403;
const NOT_FOUND_STATUS = 404;

export const { readAllQuietly, readQuietly } =
  createQuietReads(requestScheduler);

/** A service type the person can't open has nothing to say; every other failure is one. */
export const orNoAccess = async <Data>(
  read: Promise<Data>
): Promise<Data | undefined> => {
  try {
    return await read;
  } catch (error) {
    const status = error instanceof Error ? failureStatus(error) : undefined;
    if (status === FORBIDDEN_STATUS || status === NOT_FOUND_STATUS) {
      return undefined;
    }
    throw error;
  }
};
