/**
 * Browsers let requests that outlive their page carry 64 KB between them, and refuse one that
 * goes over, so only small writes ask to. Chord charts and files are the ones left out.
 */
const LASTING_BODY_LIMIT_BYTES = 8 * 1024;

/** Lets a small write finish after its tab closes, so a change just made isn't lost. */
export const withLastingWrites = (init: RequestInit = {}): RequestInit => {
  const { method = "GET", body } = init;
  const lasts =
    method !== "GET" &&
    (body === undefined ||
      body === null ||
      // The product client sends JSON as bytes.
      (ArrayBuffer.isView(body) &&
        body.byteLength <= LASTING_BODY_LIMIT_BYTES));
  return lasts ? { ...init, keepalive: true } : init;
};
