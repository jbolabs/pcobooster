import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { Printer } from "lucide-react";
import { useState } from "react";

import { PrintedPages } from "@/components/printed-pages";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { useServiceTypes } from "@/hooks/use-service-types";
import type { WeekPlan } from "@/hooks/use-weeks";
import { ReplayMask } from "@/lib/replay-mask";
import { buildWeeksPaper } from "@/lib/schedule/weeks-paper";
import type { PaperCell, PaperTeam } from "@/lib/schedule/weeks-paper";
import type { WeeksView } from "@/lib/weeks-view";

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
const PaperWeeks = ({
  title,
  view,
  weeks,
  teams,
}: {
  title: string;
  view: WeeksView;
  weeks: readonly WeekPlan[];
  teams: readonly PaperTeam[];
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  return (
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
            {weeks.map(({ plan, dateKey }) => (
              <th
                key={plan.id}
                scope="col"
                className="pr-3 pb-2 text-sm font-semibold"
              >
                {formatCalendarDateLabel(
                  new Date(dateKey),
                  orgTimeZone,
                  "weekdayMonthDay"
                )}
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
};

/** Prints the view on screen, for every team or one. */
export const PrintWeeksButton = ({
  serviceTypeId,
  view,
  weeks,
}: {
  serviceTypeId: string;
  view: WeeksView;
  weeks: readonly WeekPlan[];
}) => {
  const { data: serviceTypes } = useServiceTypes();
  const [printing, setPrinting] = useState<readonly PaperTeam[] | null>(null);
  // A saved copy can be out of date, and paper can't catch up.
  const ready = weeks.every(
    ({ current, groups }) => current && groups !== undefined
  );
  const teams = buildWeeksPaper(
    view,
    weeks.map(({ groups }) => groups ?? [])
  );
  if (teams.length === 0) {
    return null;
  }
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              className="max-md:hidden"
              disabled={!ready}
            />
          }
        >
          <Printer aria-hidden />
          Print
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          {teams.length === 1 ? null : (
            <>
              <DropdownMenuItem
                onClick={() => {
                  setPrinting(teams);
                }}
              >
                All teams
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          {teams.map((team) => (
            <DropdownMenuItem
              key={team.id}
              onClick={() => {
                setPrinting([team]);
              }}
            >
              {team.name}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {printing === null ? null : (
        <PrintedPages
          onPrinted={() => {
            setPrinting(null);
          }}
        >
          <PaperWeeks
            title={
              serviceTypes?.find(({ id }) => id === serviceTypeId)?.name ??
              "Schedule"
            }
            view={view}
            weeks={weeks}
            teams={printing}
          />
        </PrintedPages>
      )}
    </>
  );
};
