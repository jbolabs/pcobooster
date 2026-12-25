import {
  Calendar04Icon,
  MusicNote03Icon,
  UserIcon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";
import {
  formatCalendarDateLabel,
  orgCalendarDaysBetween,
} from "@pcobooster/planning-center-models/calendar";
import { formatPlanDetail } from "@pcobooster/planning-center-models/service-plans";
import type { RegisterableHotkey } from "@tanstack/react-hotkeys";
import { useNavigate } from "@tanstack/react-router";
import { useDeferredValue, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { CommandRetry } from "@/components/command-retry";
import { HotkeyChord } from "@/components/hotkey-chord";
import { SidebarNavIcon } from "@/components/sidebar-nav-icon";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { LoadingBar } from "@/components/ui/loading-bar";
import {
  usePersonResults,
  usePlanResults,
  useSongResults,
} from "@/hooks/use-command-results";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePrefetchPage } from "@/hooks/use-page-prefetch";
import {
  useCreateActions,
  usePlanViewActions,
  useSectionActions,
  useSettingActions,
  useSongViewActions,
} from "@/hooks/use-palette-actions";
import type { PaletteAction } from "@/hooks/use-palette-actions";
import { usePlanRoute } from "@/hooks/use-plan-route";
import { currentDate } from "@/lib/clock";
import { rankCommands } from "@/lib/command-search";
import { highlightedPage } from "@/lib/page-target";
import type { PageTarget } from "@/lib/page-target";
import { ReplayMask } from "@/lib/replay-mask";
import { planWorkspaceLink } from "@/lib/schedule-navigation";

const ACTION_LIMIT = 6;
/** A plan this many days away could be read as another year's, so its date says which. */
const YEAR_SHOWN_AFTER_DAYS = 180;

interface PaletteEntry {
  readonly id: string;
  readonly icon: IconSvgElement;
  readonly label: ReactNode;
  /** Beside the name: what the plan is about, who wrote the song. */
  readonly detail?: string | null;
  /** At the end of the row: when a plan is. */
  readonly meta?: string;
  readonly binding?: RegisterableHotkey;
  /** The page it opens, loaded early once someone rests on it. */
  readonly target?: PageTarget;
  readonly run: () => void;
}

interface PaletteGroup {
  readonly heading: string;
  /** The group's best match; the closest group lists first. */
  readonly score: number;
  readonly entries: readonly PaletteEntry[];
}

const PaletteRow = ({
  entry,
  onChoose,
}: {
  entry: PaletteEntry;
  onChoose: (entry: PaletteEntry) => void;
}) => (
  <CommandItem
    value={entry.id}
    onSelect={() => {
      onChoose(entry);
    }}
  >
    <SidebarNavIcon icon={entry.icon} className="text-muted-foreground" />
    <span className="flex min-w-0 flex-1 items-baseline gap-2">
      <span className="max-w-full shrink-0 truncate">{entry.label}</span>
      <span className="text-muted-foreground min-w-0 truncate text-xs font-normal">
        {entry.detail}
      </span>
    </span>
    <span
      data-slot="command-shortcut"
      className="text-muted-foreground shrink-0 text-xs font-normal tabular-nums"
    >
      {entry.binding === undefined ? (
        entry.meta
      ) : (
        <HotkeyChord
          id={`palette-${entry.id}`}
          binding={entry.binding}
          className="pointer-coarse:hidden"
        />
      )}
    </span>
  </CommandItem>
);

const actionGroup = (
  heading: string,
  actions: readonly PaletteAction[],
  query: string
): PaletteGroup => {
  const ranked = rankCommands(actions, (action) => action, query, ACTION_LIMIT);
  return {
    heading,
    score: ranked[0]?.score ?? 0,
    entries: ranked.map(({ item }) => item),
  };
};

/** What the palette lists: places to start with nothing typed, then the closest matches. */
const usePaletteGroups = (query: string) => {
  const navigate = useNavigate();
  const planRoute = usePlanRoute();
  const orgTimeZone = useOrganizationTimeZone();
  // One "now" per opening keeps the order still while someone types.
  const now = useMemo(() => currentDate(), []);
  const views = usePlanViewActions().filter(({ current }) => !current);
  const sections = useSectionActions();
  const songViews = useSongViewActions();
  const creates = useCreateActions();
  const settings = useSettingActions();
  const plans = usePlanResults(query, now);
  const songs = useSongResults(query, now);
  const people = usePersonResults(query);

  const planGroup: PaletteGroup = {
    heading: query === "" ? "Upcoming" : "Plans",
    score: plans.results[0]?.score ?? 0,
    // The open plan's own views are listed instead.
    entries: plans.results.flatMap(({ item }) =>
      item.planId === planRoute?.planId
        ? []
        : [
            {
              id: `plan:${item.planId}`,
              icon: Calendar04Icon,
              label: item.serviceTypeName,
              detail: formatPlanDetail(item),
              meta: formatCalendarDateLabel(
                item.sortDate,
                orgTimeZone,
                Math.abs(
                  orgCalendarDaysBetween(now, item.sortDate, orgTimeZone)
                ) < YEAR_SHOWN_AFTER_DAYS
                  ? "weekdayMonthDay"
                  : "weekdayMonthDayYear"
              ),
              target: {
                page: "plan" as const,
                serviceTypeId: item.serviceTypeId,
                planId: item.planId,
                seriesId: item.seriesId,
              },
              run: () => {
                const link = planWorkspaceLink(item.serviceTypeId, item.planId);
                // From another plan, stay on the view being compared.
                void navigate(
                  planRoute === null
                    ? link
                    : {
                        ...link,
                        params: { ...link.params, view: planRoute.view },
                      }
                );
              },
            },
          ]
    ),
  };
  const songGroup: PaletteGroup = {
    heading: query === "" ? "Recent songs" : "Songs",
    score: songs.results[0]?.score ?? 0,
    entries: songs.results.map(({ item }) => ({
      id: `song:${item.id}`,
      icon: MusicNote03Icon,
      label: item.title,
      detail: item.author,
      target: { page: "song", songId: item.id },
      run: () => {
        void navigate({ to: "/songs/$songId", params: { songId: item.id } });
      },
    })),
  };
  const personGroup: PaletteGroup = {
    heading: query === "" ? "Recent people" : "People",
    score: people.results[0]?.score ?? 0,
    entries: people.results.map(({ item }) => ({
      id: `person:${item.id}`,
      icon: UserIcon,
      label: <ReplayMask>{item.name}</ReplayMask>,
      detail: item.teams,
      target: { page: "person", personId: item.id },
      run: () => {
        void navigate({
          to: "/people/$personId",
          params: { personId: item.id },
        });
      },
    })),
  };

  const groups: PaletteGroup[] =
    query === ""
      ? [
          { heading: "This plan", score: 0, entries: views },
          planGroup,
          songGroup,
          personGroup,
          { heading: "Go to", score: 0, entries: sections },
        ]
      : [
          actionGroup("This plan", views, query),
          actionGroup("Go to", [...sections, ...songViews], query),
          planGroup,
          songGroup,
          personGroup,
          actionGroup("Actions", [...creates, ...settings], query),
        ].toSorted((a, b) => b.score - a.score);
  return {
    groups: groups.filter((group) => group.entries.length > 0),
    loading: plans.loading || songs.loading || people.loading,
    failures: [
      { id: "retry:plans", label: "Couldn’t search plans", ...plans },
      { id: "retry:songs", label: "Couldn’t search songs", ...songs },
      { id: "retry:people", label: "Couldn’t search people", ...people },
    ].flatMap(({ id, label, failure }) =>
      failure === null || query === "" ? [] : [{ id, label, failure }]
    ),
  };
};

const PaletteBody = ({ onClose }: { onClose: () => void }) => {
  const [query, setQuery] = useState("");
  const [highlighted, setHighlighted] = useState("");
  const deferredQuery = useDeferredValue(query).trim();
  const { groups, loading, failures } = usePaletteGroups(deferredQuery);
  const entries = groups.flatMap((group) => group.entries);
  const ids = [...entries, ...failures].map(({ id }) => id);
  // Results change under the highlight; Enter always opens something on screen.
  const active = ids.includes(highlighted) ? highlighted : (ids[0] ?? "");
  usePrefetchPage(highlightedPage(entries, active, deferredQuery !== ""));

  return (
    <Command
      shouldFilter={false}
      value={active}
      onValueChange={setHighlighted}
      label="Search"
      loop
    >
      <CommandInput
        value={query}
        onValueChange={(next) => {
          setQuery(next);
          // A new search starts from its best match.
          setHighlighted("");
        }}
        placeholder="Search plans, songs, people"
        autoFocus
      />
      <LoadingBar active={loading && deferredQuery !== ""} />
      <CommandList className="h-[min(24rem,60svh)] max-h-none">
        {loading || failures.length > 0 ? null : (
          <CommandEmpty>No results for “{deferredQuery}”</CommandEmpty>
        )}
        {groups.map((group) => (
          <CommandGroup key={group.heading} heading={group.heading}>
            {group.entries.map((entry) => (
              <PaletteRow
                key={entry.id}
                entry={entry}
                onChoose={(chosen) => {
                  onClose();
                  chosen.run();
                }}
              />
            ))}
          </CommandGroup>
        ))}
        {failures.length === 0 ? null : (
          <CommandGroup>
            {failures.map(({ id, label, failure }) => (
              <CommandRetry
                key={id}
                value={id}
                label={label}
                failure={failure}
              />
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </Command>
  );
};

/** Opens anything by name: plans, songs, people, and the app's own actions. */
export const CommandPalette = ({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <CommandDialog
    open={open}
    onOpenChange={onOpenChange}
    title="Search"
    description="Open a plan, song, or person, or run an action"
    className="top-1/5 sm:max-w-xl"
  >
    {/* Mounted while open, so each opening starts fresh. */}
    <PaletteBody
      onClose={() => {
        onOpenChange(false);
      }}
    />
  </CommandDialog>
);
