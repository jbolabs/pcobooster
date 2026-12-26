import type { OpenSpot } from "@pcobooster/contracts/http/my-schedule";
import { formatCalendarDateLabel } from "@pcobooster/planning-center-models/calendar";
import { formatTimeOfDay } from "@pcobooster/planning-center-models/plan-overview";
import { CalendarPlus } from "lucide-react";
import { useState } from "react";

import { QueryDataBoundary } from "@/components/query-data-boundary";
import { Button } from "@/components/ui/button";
import {
  Panel,
  PanelBody,
  PanelHeading,
  PanelRows,
} from "@/components/ui/panel";
import { Spinner } from "@/components/ui/spinner";
import { useMyOpenSpots } from "@/hooks/use-my-open-spots";
import type { SignupSpot } from "@/hooks/use-my-open-spots";
import { useSignUp } from "@/hooks/use-sign-up";

/** A busy church can have dozens; the soonest few keep the rest of the page in reach. */
const COLLAPSED_COUNT = 5;

const OpenSpotRow = ({
  spot,
  orgTimeZone,
  note,
  onPoint,
}: {
  spot: SignupSpot;
  orgTimeZone: string;
  /** What else is on that day, when it matters to signing up. */
  note: string | null;
  onPoint: (spot: SignupSpot | null) => void;
}) => {
  const signUp = useSignUp();
  const { assignment, serviceTimes, signup, sortDate } = spot;
  const times = serviceTimes
    // A narrow row wraps between times, never inside one.
    .map((time) => formatTimeOfDay(time, orgTimeZone).replace(" ", "\u00A0"))
    .join(", ");
  const date = (style: "weekday" | "monthDay") =>
    formatCalendarDateLabel(sortDate, orgTimeZone, style);
  return (
    <li
      className="flex items-center gap-4 px-3.5 py-2.5 text-sm"
      onPointerEnter={() => {
        onPoint(spot);
      }}
      onPointerLeave={() => {
        onPoint(null);
      }}
    >
      <span className="w-14 shrink-0 self-start tabular-nums">
        <span className="block font-medium">{date("monthDay")}</span>
        <span className="text-muted-foreground block">{date("weekday")}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">
          {signup.serviceTypeName}
        </span>
        <span className="text-muted-foreground block">
          {assignment}
          {assignment === "" || times === "" ? null : (
            <span className="max-sm:hidden"> · </span>
          )}
          <span className="max-sm:block">{times}</span>
        </span>
        {note === null ? null : (
          <span className="text-status-scheduled block">{note}</span>
        )}
      </span>
      <Button
        variant="outline"
        size="sm"
        aria-label={`Sign up for ${assignment}, ${date("monthDay")}`}
        disabled={signUp.isPending}
        onClick={() => {
          signUp.mutate(spot);
        }}
      >
        {signUp.isPending ? <Spinner /> : null}
        Sign up
      </Button>
    </li>
  );
};

/** Spots on the person's teams that they can take themselves. Absent when there are none. */
export const OpenSpotsPanel = ({
  orgTimeZone,
  noteFor,
  onPoint,
}: {
  orgTimeZone: string;
  noteFor: (spot: OpenSpot) => string | null;
  onPoint: (spot: OpenSpot | null) => void;
}) => {
  const { spots, query } = useMyOpenSpots();
  const [expanded, setExpanded] = useState(false);
  const noted = spots.map((spot) => ({
    spot,
    note:
      noteFor(spot) ??
      (spot.hasConflict ? "Conflicts with your schedule" : null),
  }));
  // The short list leaves out days that clash; the full one shows them, with why.
  const free = noted.filter(({ note }) => note === null);
  const listed = expanded
    ? noted
    : (free.length > 0 ? free : noted).slice(0, COLLAPSED_COUNT);
  return (
    <QueryDataBoundary title="Couldn’t load open spots" query={query}>
      {spots.length === 0 ? null : (
        <Panel>
          <PanelHeading
            icon={<CalendarPlus />}
            title="Open spots"
            summary={spots.length}
          />
          <PanelBody>
            <ul className="divide-border/60 flex flex-col divide-y">
              {listed.map(({ spot, note }) => (
                <OpenSpotRow
                  key={`${spot.signup.id}:${spot.id}`}
                  spot={spot}
                  orgTimeZone={orgTimeZone}
                  note={note}
                  onPoint={onPoint}
                />
              ))}
            </ul>
            {listed.length < spots.length ? (
              <PanelRows>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setExpanded(true);
                  }}
                >
                  Show all {spots.length}
                </Button>
              </PanelRows>
            ) : null}
          </PanelBody>
        </Panel>
      )}
    </QueryDataBoundary>
  );
};
