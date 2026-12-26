import type { ReactNode } from "react";

import { packColumns } from "@/lib/pack-columns";
import type { PackedCard } from "@/lib/pack-columns";
import { cn } from "@/lib/utils";

/** One narrow column keeps the cards' own order, whichever column each sits in when wide. */
const narrowOrderClassNames = [
  "@max-2xl:order-1",
  "@max-2xl:order-2",
  "@max-2xl:order-3",
  "@max-2xl:order-4",
  "@max-2xl:order-5",
];

/**
 * Cards in two columns that stack on their own, so a long card never opens a gap beside it.
 * `rows` is how many rows each card lists; give an estimate while it loads.
 */
export const PackedColumns = ({
  cards,
}: {
  cards: readonly (PackedCard<string> & { card: ReactNode })[];
}) => (
  <div className="flex flex-col gap-3 @2xl:grid @2xl:grid-cols-2 @2xl:items-start">
    {packColumns(cards).map((column, index) => (
      <div
        key={index === 0 ? "left" : "right"}
        className="flex min-w-0 flex-col gap-3 @max-2xl:contents"
      >
        {column.map((key) => {
          const position = cards.findIndex((card) => card.key === key);
          return (
            <div key={key} className={cn(narrowOrderClassNames[position])}>
              {cards[position]?.card}
            </div>
          );
        })}
      </div>
    ))}
  </div>
);
