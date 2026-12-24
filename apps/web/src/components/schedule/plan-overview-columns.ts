export type ColumnCard = "people" | "songs" | "times" | "files";

type Columns = [left: ColumnCard[], right: ColumnCard[]];

/** A card's height in rows: its header, then its rows or one line saying it's empty. */
const cardHeight = (rows: number) => 1 + Math.max(rows, 1);

/**
 * Which cards share a column. People opens the left one and Songs the right; Times and Files
 * then join whichever is shorter, so the columns end close together whatever a plan holds.
 * Takes how many rows each card lists, or `null` until they have all loaded.
 */
export const overviewColumns = (
  rows: { people: number; songs: number; times: number } | null
): Columns => {
  const left: ColumnCard[] = ["people"];
  const right: ColumnCard[] = ["songs"];
  if (rows === null) {
    return [
      [...left, "files"],
      [...right, "times"],
    ];
  }
  // The staffing bar and its legend take one more row.
  let leftHeight = cardHeight(rows.people) + 1;
  let rightHeight = cardHeight(rows.songs);
  if (leftHeight < rightHeight) {
    left.push("times");
    leftHeight += cardHeight(rows.times);
  } else {
    right.push("times");
    rightHeight += cardHeight(rows.times);
  }
  (leftHeight <= rightHeight ? left : right).push("files");
  return [left, right];
};
