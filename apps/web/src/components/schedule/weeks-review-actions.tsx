import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { ROTATIONS } from "@pcobooster/planning-center-models/rotation";
import type { Rotation } from "@pcobooster/planning-center-models/rotation";
import type { ReactNode } from "react";

import { ShellStatus } from "@/components/shell-status";
import { SidebarChromeTrigger } from "@/components/sidebar-chrome-trigger";
import { Button } from "@/components/ui/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import type { WeekPlan } from "@/hooks/use-weeks";
import type { WeeksRepeat } from "@/hooks/use-weeks-repeat";

/** Which weeks these are, now that the choice of service type is put away. */
const ReviewScope = ({
  serviceTypeName,
  weeks,
}: {
  serviceTypeName: string | undefined;
  weeks: readonly WeekPlan[];
}) => {
  const timeZone = useOrganizationTimeZone();
  const days = [
    ...new Set(
      [weeks.at(0), weeks.at(-1)].flatMap((week) =>
        week === undefined
          ? []
          : [
              formatCalendarDateLabel(
                new Date(week.dateKey),
                timeZone,
                "monthDay"
              ),
            ]
      )
    ),
  ];
  return (
    <p className="text-muted-foreground truncate text-sm">
      {serviceTypeName}
      <span className="max-md:hidden">
        {serviceTypeName === undefined ? null : " · "}
        {days.join(" to ")}
      </span>
    </p>
  );
};

/** Takes the place of the page's header while people are being chosen, so only that is on offer. */
export const ReviewHeader = ({
  title,
  serviceTypeName,
  weeks,
  adding,
  added,
  picked,
  remaining,
  onCancel,
  onAdd,
  children,
}: {
  title: string;
  serviceTypeName: string | undefined;
  /** The weeks people are being chosen for. */
  weeks: readonly WeekPlan[];
  adding: boolean;
  added: number;
  picked: number;
  remaining: number;
  onCancel: () => void;
  onAdd: () => void;
  /** What the suggestions are limited to. */
  children: ReactNode;
}) => (
  <>
    <header className="flex shrink-0 items-center gap-2 md:min-h-9">
      <div className="contents max-md:hidden">
        <SidebarChromeTrigger when="inset" />
      </div>
      <div className="min-w-0 flex-1">
        <h1 className="text-xl leading-tight font-semibold tracking-tight">
          {title}
        </h1>
        <ReviewScope serviceTypeName={serviceTypeName} weeks={weeks} />
      </div>
      <div className="contents max-md:hidden">
        <ShellStatus />
      </div>
      <Button
        type="button"
        variant="ghost"
        disabled={adding}
        onClick={onCancel}
      >
        Cancel
      </Button>
      <Button
        type="button"
        disabled={adding || remaining === 0}
        onClick={onAdd}
      >
        {adding ? <Spinner /> : null}
        {adding
          ? `Adding ${added + 1} of ${picked}`
          : `Add ${remaining || ""}`.trim()}
      </Button>
    </header>
    <div className="flex shrink-0 flex-wrap items-center gap-2 empty:hidden">
      {children}
    </div>
  </>
);

const ROTATION_LABELS: Record<Rotation, string> = {
  2: "Every 2 weeks",
  3: "Every 3 weeks",
  4: "Every 4 weeks",
  5: "Every 5 weeks",
  month: "Same week each month",
};

const POSITION_VALUE = "position";

/** Limits a review to one team; nothing to choose when there is only one. */
export const ReviewTeamSelect = ({
  label,
  teamId,
  position = null,
  teams,
  disabled,
  onChange,
}: {
  label: string;
  /** Every team when null. */
  teamId: string | null;
  /** The one position it is limited to; a choice only until another is made. */
  position?: { name: string } | null;
  teams: readonly { id: string; name: string }[];
  disabled: boolean;
  onChange: (teamId: string | null) => void;
}) =>
  teams.length < 2 && teamId === null ? null : (
    <NativeSelect
      aria-label={label}
      className="min-w-0 max-md:flex-2"
      value={position === null ? (teamId ?? "") : POSITION_VALUE}
      disabled={disabled}
      onChange={(event) => {
        onChange(event.target.value || null);
      }}
    >
      {position === null ? null : (
        <NativeSelectOption value={POSITION_VALUE}>
          {position.name}
        </NativeSelectOption>
      )}
      <NativeSelectOption value="">All teams</NativeSelectOption>
      {teams.map(({ id, name }) => (
        <NativeSelectOption key={id} value={id}>
          {name}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );

/** Which team takes turns, and how often its turn comes round. */
export const RepeatChoices = ({
  repeat: { rotation, teamId },
  teams,
  isEmpty,
  disabled,
  onChange,
}: {
  repeat: WeeksRepeat;
  teams: readonly { id: string; name: string }[];
  /** Nobody is left to bring back. */
  isEmpty: boolean;
  disabled: boolean;
  onChange: (change: Partial<WeeksRepeat>) => void;
}) => (
  <div className="flex min-w-0 flex-wrap items-center gap-2 max-md:w-full">
    <ReviewTeamSelect
      label="Team to repeat"
      teamId={teamId}
      teams={teams}
      disabled={disabled}
      onChange={(next) => {
        onChange({ teamId: next });
      }}
    />
    <NativeSelect
      aria-label="How often"
      className="min-w-0 max-md:flex-3"
      value={rotation}
      disabled={disabled}
      onChange={(event) => {
        const next = ROTATIONS.find((option) => option === event.target.value);
        if (next !== undefined) {
          onChange({ rotation: next });
        }
      }}
    >
      {ROTATIONS.map((option) => (
        <NativeSelectOption key={option} value={option}>
          {ROTATION_LABELS[option]}
        </NativeSelectOption>
      ))}
    </NativeSelect>
    {isEmpty ? (
      <span className="text-muted-foreground px-2 text-sm">
        No one to bring back
      </span>
    ) : null}
  </div>
);
