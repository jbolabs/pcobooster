import type { WeekPlan } from "@/hooks/use-weeks";
import { ReplayMask } from "@/lib/replay-mask";
import type { PaperCell, PaperTeam } from "@/lib/schedule/weeks-paper";
import type { WeeksGridView } from "@/lib/weeks-view";

const Cell = ({ cell: { entries, open } }: { cell: PaperCell }) => (
  <>
    {entries.map(({ key, text, confirmed }) => (
      <span key={key} className="block">
        <ReplayMask>{text}</ReplayMask>
        {confirmed ? null : "?"}
      </span>
    ))}
    {Array.from({ length: open }, (_, line) => (
      <span
        key={line}
        className="border-foreground/40 block h-5 w-4/5 border-b"
      />
    ))}
  </>
);

/** The weeks as a table that repeats its dates on every sheet. */
export const PaperWeeks = ({
  title,
  view,
  weeks,
  dateLabels,
  teams,
}: {
  title: string;
  view: WeeksGridView;
  weeks: readonly WeekPlan[];
  dateLabels: readonly string[];
  teams: readonly PaperTeam[];
}) => (
  <section className="paper-landscape">
    <h1 className="mb-3 text-2xl font-semibold tracking-tight">{title}</h1>
    <table className="w-full table-fixed text-left text-xs">
      <thead>
        <tr className="align-bottom">
          <th scope="col" className="w-32">
            <span className="sr-only">
              {view === "people" ? "Person" : "Position"}
            </span>
          </th>
          {weeks.map(({ plan }, index) => (
            <th
              key={plan.id}
              scope="col"
              className="pr-3 pb-2 text-sm font-semibold"
            >
              {dateLabels[index]}
              <span className="text-muted-foreground line-clamp-2 text-xs font-normal">
                {plan.seriesTitle ?? plan.title}
              </span>
            </th>
          ))}
        </tr>
      </thead>
      {teams.map(({ id, name, rows }) => (
        <tbody key={id}>
          <tr className="break-inside-avoid break-after-avoid">
            <th
              scope="rowgroup"
              colSpan={weeks.length + 1}
              className="pt-4 pb-1 text-sm font-semibold"
            >
              {name}
            </th>
          </tr>
          {rows.map(({ key, label, cells }) => (
            <tr key={key} className="break-inside-avoid align-top">
              <th
                scope="row"
                className="border-border border-t py-1.5 pr-3 font-medium"
              >
                <ReplayMask>{label}</ReplayMask>
              </th>
              {weeks.map(({ plan }, index) => {
                const cell = cells[index];
                return (
                  <td
                    key={plan.id}
                    className="border-border border-t py-1.5 pr-3"
                  >
                    {cell === undefined ? null : <Cell cell={cell} />}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  </section>
);
