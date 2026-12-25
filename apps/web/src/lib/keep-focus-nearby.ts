const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]';
const FIELD = "input, select, textarea, [contenteditable=true]";

/** Long enough for a closing dialog to hand focus back by itself. */
const SETTLE_MS = 150;

/** Where a control stood: each ancestor, nearest first, with the child that held it. */
interface Place {
  element: HTMLElement;
  trail: { ancestor: Element; index: number }[];
  /** The page it was on: places on another page mean nothing on this one. */
  pathname: string;
}

const placeOf = (element: HTMLElement): Place => {
  const trail: Place["trail"] = [];
  let child: Element = element;
  for (
    let ancestor = child.parentElement;
    ancestor !== null && ancestor !== element.ownerDocument.body;
    ancestor = ancestor.parentElement
  ) {
    trail.push({
      ancestor,
      index: Array.prototype.indexOf.call(ancestor.children, child),
    });
    child = ancestor;
  }
  return { element, trail, pathname: element.ownerDocument.location.pathname };
};

const canTakeFocus = (element: Element): element is HTMLElement =>
  element instanceof HTMLElement &&
  element.matches(FOCUSABLE) &&
  element.tabIndex >= 0 &&
  element.closest('[inert], [aria-hidden="true"]') === null &&
  element.checkVisibility();

/** Buttons and links come first, so the next key pressed never edits a field. */
const controlIn = (root: Element): HTMLElement | null => {
  const controls = [root, ...root.querySelectorAll(FOCUSABLE)].filter(
    canTakeFocus
  );
  return (
    controls.find((control) => !control.matches(FIELD)) ?? controls[0] ?? null
  );
};

/** The control that took this one's place, else the closest one around it. */
const nearestTo = ({ element, trail }: Place): HTMLElement | null => {
  if (element.isConnected && canTakeFocus(element)) {
    return element;
  }
  for (const { ancestor, index } of trail) {
    if (ancestor.isConnected) {
      const children = [...ancestor.children];
      const closestFirst = [
        ...children.slice(index),
        ...children.slice(0, index).toReversed(),
      ];
      for (const child of closestFirst) {
        const control = controlIn(child);
        if (control !== null) {
          return control;
        }
      }
    }
  }
  return null;
};

/**
 * Browsers drop focus to the top of the page when the focused control goes
 * away, so deleting a row or answering a request would send someone on a
 * keyboard back to the start. This moves focus to the closest control left, or
 * to the page itself after moving to another page. Pointer use is left alone.
 */
export const keepFocusNearby = (
  document: Document,
  pageId: string
): (() => void) => {
  const listeners = new AbortController();
  let usingKeyboard = false;
  let keyHeld = false;
  let last: Place | null = null;
  let lastOnPage: Place | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const isLost = () =>
    usingKeyboard &&
    last !== null &&
    (document.activeElement === null ||
      document.activeElement === document.body) &&
    !last.element.isConnected;

  const recover = () => {
    timer = undefined;
    // A held key would press whatever receives focus.
    if (keyHeld || !isLost() || last === null) {
      return;
    }
    const page = document.querySelector<HTMLElement>(`#${pageId}`);
    const samePage = last.pathname === document.location.pathname;
    const target =
      (samePage ? nearestTo(last) : null) ??
      (samePage && lastOnPage !== null ? nearestTo(lastOnPage) : null) ??
      page;
    target?.focus({ preventScroll: target === page });
  };

  const check = () => {
    if (timer === undefined && isLost()) {
      timer = setTimeout(recover, SETTLE_MS);
    }
  };

  const observer = new MutationObserver(check);
  observer.observe(document.body, { childList: true, subtree: true });

  const options = { capture: true, signal: listeners.signal };
  document.addEventListener(
    "focusin",
    ({ target }) => {
      if (target instanceof HTMLElement && target !== document.body) {
        last = placeOf(target);
        if (target.closest(`#${pageId}`) !== null) {
          lastOnPage = last;
        }
      }
    },
    options
  );
  document.addEventListener(
    "keydown",
    () => {
      usingKeyboard = true;
      keyHeld = true;
    },
    options
  );
  document.addEventListener(
    "keyup",
    () => {
      keyHeld = false;
      check();
    },
    options
  );
  document.addEventListener(
    "pointerdown",
    () => {
      usingKeyboard = false;
      keyHeld = false;
    },
    options
  );
  document.addEventListener(
    "click",
    (event) => {
      // Screen readers press controls without a key or a pointer.
      if (event.detail === 0) {
        usingKeyboard = true;
      }
    },
    options
  );

  return () => {
    listeners.abort();
    observer.disconnect();
    clearTimeout(timer);
  };
};
