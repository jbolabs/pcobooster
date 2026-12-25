/** What covers the page and reads as a place of its own: dialogs, drawers, the phone menu. */
const LAYERS =
  '[data-slot="dialog-content"], [data-slot="sheet-content"], [data-slot="drawer-popup"], [data-slot="mobile-menu-overlay"]';

/** The topmost open layer; later ones render after the ones they cover. */
export const topOpenLayer = (): Element | undefined =>
  [...document.querySelectorAll<HTMLElement>(LAYERS)].findLast(
    (layer) => layer.dataset.open !== undefined
  );
