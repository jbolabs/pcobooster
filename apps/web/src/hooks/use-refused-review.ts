import { Forbidden } from "@pcobooster/contracts/faults/forbidden";

import { useAccessReview } from "@/components/access/access-review";

/** Opens the access review when limited access is why a read failed, since trying again won’t help. */
export const useRefusedReview = (error: Error | null): (() => void) | null => {
  const { openReview, restricted, demo } = useAccessReview();
  return error instanceof Forbidden && restricted && !demo ? openReview : null;
};
