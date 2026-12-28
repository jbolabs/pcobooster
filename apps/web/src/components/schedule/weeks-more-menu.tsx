import { buildWeeksGrid } from "@pcobooster/planning-center-models/weeks-grid";
import {
  ArrowLeftRight,
  Check,
  Copy,
  Ellipsis,
  ListMusic,
  Printer,
  Repeat,
} from "@pcobooster/ui/icons";
import { Link } from "@tanstack/react-router";
import { useState } from "react";

import { PrintedPages } from "@/components/printed-pages";
import { PaperTeamItems } from "@/components/schedule/paper-team-items";
import { PaperWeeks } from "@/components/schedule/paper-weeks";
import { TradeWeeksDialog } from "@/components/schedule/trade-weeks-dialog";
import type { TradingTeam } from "@/components/schedule/trade-weeks-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCopyText } from "@/hooks/use-copy-text";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import {
  usePlanControls,
  useSectionAccess,
} from "@/hooks/use-planning-center-access";
import { useServiceTypes } from "@/hooks/use-service-types";
import type { WeekPlan } from "@/hooks/use-weeks";
import { weekDateLabels } from "@/lib/schedule/week-date-labels";
import { buildWeeksPaper } from "@/lib/schedule/weeks-paper";
import type { PaperTeam } from "@/lib/schedule/weeks-paper";
import { weeksText } from "@/lib/schedule/weeks-text";
import { weeksToTrade } from "@/lib/schedule/weeks-to-trade";
import type { WeeksGridView } from "@/lib/weeks-view";

const tradeLabel = (
  <>
    <ArrowLeftRight aria-hidden />
    Trade weeks
  </>
);

/** Picks the team whose weeks trade; only asks when there is more than one. */
const TradeItems = ({
  teams,
  onChoose,
}: {
  teams: readonly TradingTeam[];
  onChoose: (team: TradingTeam) => void;
}) => {
  const [only, ...others] = teams;
  if (only === undefined) {
    return null;
  }
  return others.length === 0 ? (
    <DropdownMenuItem
      onSelect={() => {
        onChoose(only);
      }}
    >
      {tradeLabel}
    </DropdownMenuItem>
  ) : (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>{tradeLabel}</DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-52">
        {teams.map((team) => (
          <DropdownMenuItem
            key={team.teamId}
            onSelect={() => {
              onChoose(team);
            }}
          >
            {team.teamName}
          </DropdownMenuItem>
        ))}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
};

/** Copies the view on screen as a message, or prints it, for every team or one. */
const ShareItems = ({
  teams,
  ready,
  onCopy,
  onPrint,
}: {
  teams: readonly PaperTeam[];
  ready: boolean;
  onCopy: (teams: readonly PaperTeam[]) => void;
  onPrint: (teams: readonly PaperTeam[]) => void;
}) => (
  <>
    <DropdownMenuSub>
      <DropdownMenuSubTrigger disabled={!ready}>
        <Copy aria-hidden />
        Copy as text
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-52">
        <PaperTeamItems teams={teams} onChoose={onCopy} />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
    <DropdownMenuSub>
      <DropdownMenuSubTrigger disabled={!ready} className="max-md:hidden">
        <Printer aria-hidden />
        Print
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-52">
        <PaperTeamItems teams={teams} onChoose={onPrint} />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  </>
);

/** The teams that can trade, once two weeks are ahead. */
const teamsToTrade = (
  weeks: readonly WeekPlan[],
  canScheduleTeam: (teamId: string) => boolean
): readonly TradingTeam[] =>
  weeksToTrade(weeks) === null
    ? []
    : buildWeeksGrid(weeks.map(({ groups }) => groups)).filter(({ teamId }) =>
        canScheduleTeam(teamId)
      );

/** A service type’s sets side by side. */
const SetsItem = ({
  serviceTypeId,
  separated,
}: {
  serviceTypeId: string;
  separated: boolean;
}) => (
  <>
    {separated ? <DropdownMenuSeparator inset /> : null}
    <DropdownMenuItem
      render={
        <Link to="/songs" search={{ view: "sets", type: serviceTypeId }} />
      }
    >
      <ListMusic aria-hidden />
      Sets
    </DropdownMenuItem>
  </>
);

/** What people do with these weeks now and then, kept out of the way of filling them. */
export const WeeksMoreMenu = ({
  serviceTypeId,
  view,
  weeks,
  teamIds,
  onRepeat,
}: {
  serviceTypeId: string;
  view: WeeksGridView;
  weeks: readonly WeekPlan[];
  /** The only teams to act on; every team when absent. */
  teamIds?: ReadonlySet<string>;
  /** Absent where no earlier team can be brought back. */
  onRepeat?: () => void;
}) => {
  const { data: serviceTypes } = useServiceTypes();
  const { songs: canSeeSongs } = useSectionAccess();
  const { canScheduleTeam } = usePlanControls(serviceTypeId);
  const { copied, copy } = useCopyText("Your browser blocked copying.");
  const [printing, setPrinting] = useState<readonly PaperTeam[] | null>(null);
  const [trading, setTrading] = useState<TradingTeam | null>(null);
  const dateLabels = weekDateLabels(
    weeks.map(({ dateKey }) => dateKey),
    useOrganizationTimeZone()
  );
  const shown = weeks.map((week): WeekPlan => ({
    ...week,
    groups:
      teamIds === undefined
        ? week.groups
        : week.groups?.filter(({ teamId }) => teamIds.has(teamId)),
  }));
  const paper = buildWeeksPaper(
    view,
    shown.map(({ groups }) => groups ?? [])
  );
  const canShare = paper.length > 0;
  const tradingTeams = teamsToTrade(shown, canScheduleTeam);
  const canArrange = onRepeat !== undefined || tradingTeams.length > 0;
  if (!(canArrange || canShare) && !canSeeSongs) {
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
              size="icon"
              aria-label="More"
            />
          }
        >
          {copied ? <Check aria-hidden /> : <Ellipsis aria-hidden />}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          {onRepeat === undefined ? null : (
            <DropdownMenuItem onSelect={onRepeat}>
              <Repeat aria-hidden />
              Repeat
            </DropdownMenuItem>
          )}
          <TradeItems teams={tradingTeams} onChoose={setTrading} />
          {canArrange && canShare ? <DropdownMenuSeparator inset /> : null}
          {canShare ? (
            <ShareItems
              teams={paper}
              // A saved copy can be out of date, and what is shared can’t catch up.
              ready={weeks.every(
                ({ current, groups }) => current && groups !== undefined
              )}
              onCopy={(chosen) => {
                void copy(weeksText(view, chosen, dateLabels));
              }}
              onPrint={setPrinting}
            />
          ) : null}
          {canSeeSongs ? (
            <SetsItem
              serviceTypeId={serviceTypeId}
              separated={canArrange || canShare}
            />
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <span aria-live="polite" className="sr-only">
        {copied ? "Copied" : ""}
      </span>
      <TradeWeeksDialog
        serviceTypeId={serviceTypeId}
        team={trading}
        weeks={weeks}
        onClose={() => {
          setTrading(null);
        }}
      />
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
            dateLabels={dateLabels}
            teams={printing}
          />
        </PrintedPages>
      )}
    </>
  );
};
