/** Reads for details that are nice to know, sent only while nobody waits on anything else. */
import { createQuietReads } from "@pcobooster/client/quiet-reads";

import { requestScheduler } from "@/lib/request-priority";

export const { inQuietTurn, readAllQuietly, readQuietly } =
  createQuietReads(requestScheduler);
