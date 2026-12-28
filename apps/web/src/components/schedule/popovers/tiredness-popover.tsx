import { groupRankingReasons } from "@pcobooster/planning-center-models/ranking-reasons";
import type {
  RankingFact,
  RankingFactKind,
} from "@pcobooster/planning-center-models/ranking-reasons";
import {
  TIREDNESS_LABELS,
  tirednessLevel,
} from "@pcobooster/planning-center-models/tiredness";
import {
  ArrowDown,
  CalendarCheck,
  History,
  Info,
  MicVocal,
  SlidersHorizontal,
  Sparkles,
} from "@pcobooster/ui/icons";
import type { Icon } from "@pcobooster/ui/icons";
import type { ReactElement } from "react";

import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";

const factIcon: Record<RankingFactKind, Icon> = {
  history: History,
  fresh: Sparkles,
  service: CalendarCheck,
  rehearsal: MicVocal,
  preference: SlidersHorizontal,
  note: Info,
};

const RankingFactRow = ({ fact }: { fact: RankingFact }) => {
  const Icon = factIcon[fact.kind];
  return (
    <li className="flex gap-2.5">
      <span
        aria-hidden
        className="flex h-lh shrink-0 items-center text-sm leading-snug"
      >
        <Icon className="text-muted-foreground size-4" />
      </span>
      <span className="min-w-0">
        <span className="text-foreground block text-sm leading-snug">
          {fact.text}
        </span>
        {fact.adjustments.map((adjustment) => (
          <span
            key={adjustment}
            className="text-status-scheduled mt-1 flex items-start gap-1 text-xs leading-snug"
          >
            <span aria-hidden className="flex h-lh shrink-0 items-center">
              <ArrowDown className="size-3" />
            </span>
            {adjustment}
          </span>
        ))}
      </span>
    </li>
  );
};

interface TirednessPopoverProps {
  reasoning: string[] | undefined;
  tiredness: number;
  children: ReactElement;
}

/** The days behind a tiredness score, then Planning Center preferences that move their rank. */
export const TirednessPopover = ({
  reasoning,
  tiredness,
  children,
}: TirednessPopoverProps) => {
  const facts = groupRankingReasons(reasoning ?? []);
  return (
    <ResponsivePopover>
      <ResponsivePopoverTrigger render={children} />
      <ResponsivePopoverContent
        title="Tiredness"
        align="end"
        sideOffset={6}
        className="w-80"
      >
        <div className="p-3">
          <p className="flex items-baseline justify-between gap-3">
            <span className="text-foreground text-sm font-semibold tracking-tight">
              {TIREDNESS_LABELS[tirednessLevel(tiredness)]}
            </span>
            <span className="text-muted-foreground text-xs tabular-nums">
              {tiredness} of 100
            </span>
          </p>
          <ul className="mt-3 flex flex-col gap-3">
            {facts.map((fact) => (
              <RankingFactRow key={fact.text} fact={fact} />
            ))}
          </ul>
        </div>
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};
