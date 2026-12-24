/** A card and how many rows it lists. */
export interface PackedCard<Key extends string> {
  key: Key;
  rows: number;
}

/** A card's height in rows: its header, then its rows or one line saying it's empty. */
const cardHeight = (rows: number) => 1 + Math.max(rows, 1);

/**
 * Splits cards into two columns that end close together: each card, in order, joins whichever
 * column is shorter so far, the left one on a tie.
 */
export const packColumns = <Key extends string>(
  cards: readonly PackedCard<Key>[]
): [left: Key[], right: Key[]] => {
  const left: Key[] = [];
  const right: Key[] = [];
  let leftHeight = 0;
  let rightHeight = 0;
  for (const { key, rows } of cards) {
    if (leftHeight <= rightHeight) {
      left.push(key);
      leftHeight += cardHeight(rows);
    } else {
      right.push(key);
      rightHeight += cardHeight(rows);
    }
  }
  return [left, right];
};
