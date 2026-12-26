import type { RouterHistory } from "@tanstack/react-router";
import { Schema } from "effect";

import { storedJson } from "@/lib/stored-json";

const STORAGE_KEY = "pcobooster:place-after-reload";
/** Long enough for a page to load; moving it any later would be a surprise. */
const LOADING_MS = 10_000;
/** What a person does to move the page themselves. */
const TAKES_OVER = ["wheel", "touchstart", "pointerdown", "keydown"];
/** What scrolls: the window on phones, else one of a page's own regions. */
const SCROLLERS = "html, #page-content > div, [data-page-scroll]";

const storedPlace = storedJson(
  Schema.Struct({
    /** The place in the browser's history it belongs to. */
    entry: Schema.String,
    /** How far down and across each scroller is, in the page's order. */
    scrolled: Schema.Array(
      Schema.Struct({ top: Schema.Number, left: Schema.Number })
    ),
  })
);

const readPlace = () => {
  try {
    return storedPlace.parse(sessionStorage.getItem(STORAGE_KEY)) ?? null;
  } catch {
    // Storage can be blocked; the page then opens at its top.
    return null;
  }
};

const writePlace = (place: string) => {
  try {
    sessionStorage.setItem(STORAGE_KEY, place);
  } catch {
    // The same.
  }
};

/**
 * Returns a reloaded page to where it was scrolled. Phones reload a page by themselves after a
 * while in another app. The router tries once, before the page's data is there and while it is
 * still too short, so this keeps at it until the page has loaded or the person moves it.
 */
export const keepPlaceOnReload = (history: RouterHistory): void => {
  const entryOf = () => history.location.state.__TSR_key ?? "";
  const place = readPlace();
  let returning =
    place !== null &&
    place.entry === entryOf() &&
    place.scrolled.some(({ top, left }) => top > 0 || left > 0);

  window.addEventListener("pagehide", () => {
    // Left before it was back: the place it was going to still stands.
    if (returning) {
      return;
    }
    writePlace(
      JSON.stringify({
        entry: entryOf(),
        scrolled: [...document.querySelectorAll(SCROLLERS)].map(
          ({ scrollTop, scrollLeft }) => ({ top: scrollTop, left: scrollLeft })
        ),
      })
    );
  });

  if (!returning || place === null) {
    return;
  }
  const scrollBack = () => {
    if (!returning) {
      return;
    }
    for (const [index, scroller] of [
      ...document.querySelectorAll(SCROLLERS),
    ].entries()) {
      const from = place.scrolled.at(index);
      if (from !== undefined && (from.top > 0 || from.left > 0)) {
        scroller.scrollTo({ ...from, behavior: "instant" });
      }
    }
  };
  // After the router, which scrolls as a page renders.
  const observer = new MutationObserver(() => {
    requestAnimationFrame(scrollBack);
  });
  observer.observe(document, { childList: true, subtree: true });
  const listening = new AbortController();
  const stop = () => {
    returning = false;
    observer.disconnect();
    listening.abort();
  };
  for (const type of TAKES_OVER) {
    window.addEventListener(type, stop, {
      capture: true,
      passive: true,
      signal: listening.signal,
    });
  }
  const unsubscribe = history.subscribe(({ action }) => {
    // Replacing the address in place, as a page may on loading, isn't leaving it.
    if (action.type !== "REPLACE") {
      unsubscribe();
      stop();
    }
  });
  setTimeout(stop, LOADING_MS);
};
