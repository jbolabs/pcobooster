const CONTROLS = "a[href], button:not(:disabled)";

const controlsIn = (cell: Element | undefined): HTMLElement[] =>
  cell === undefined ? [] : [...cell.querySelectorAll<HTMLElement>(CONTROLS)];

/** The first of these cells with something to press. */
const firstWithControls = (
  cells: readonly (Element | undefined)[]
): HTMLElement[] =>
  cells.map(controlsIn).find((controls) => controls.length > 0) ?? [];

/** Everything on one side of a place, nearest first. */
const beyond = <T>(items: readonly T[], index: number, step: -1 | 1): T[] =>
  step === 1 ? items.slice(index + 1) : items.slice(0, index).toReversed();

const besideCell = (
  row: HTMLTableRowElement,
  cell: HTMLTableCellElement,
  place: number,
  step: -1 | 1
): HTMLElement | undefined => {
  const controls = firstWithControls(
    beyond([...row.cells], cell.cellIndex, step)
  );
  return controls[Math.min(place, controls.length - 1)];
};

const aboveOrBelow = (
  row: HTMLTableRowElement,
  cell: HTMLTableCellElement,
  place: number,
  step: -1 | 1
): HTMLElement | undefined => {
  const within = controlsIn(cell)[place + step];
  if (within !== undefined) {
    return within;
  }
  const rows = [...(row.closest("table")?.rows ?? [])];
  return firstWithControls(
    beyond(rows, row.rowIndex, step).map(({ cells }) => cells[cell.cellIndex])
  ).at(step === 1 ? 0 : -1);
};

/** What an arrow key reaches from a control in a table: the nearest one that way, past empty cells. */
export const controlTowards = (
  from: Element,
  key: string
): HTMLElement | undefined => {
  const cell = from.closest<HTMLTableCellElement>("td, th");
  const row = cell?.closest("tr");
  if (
    !(from instanceof HTMLElement) ||
    cell === null ||
    row === null ||
    row === undefined
  ) {
    return undefined;
  }
  const place = controlsIn(cell).indexOf(from);
  if (place === -1) {
    return undefined;
  }
  switch (key) {
    case "ArrowLeft": {
      return besideCell(row, cell, place, -1);
    }
    case "ArrowRight": {
      return besideCell(row, cell, place, 1);
    }
    case "ArrowUp": {
      return aboveOrBelow(row, cell, place, -1);
    }
    case "ArrowDown": {
      return aboveOrBelow(row, cell, place, 1);
    }
    default: {
      return undefined;
    }
  }
};
