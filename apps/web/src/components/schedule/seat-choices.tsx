import { summarizeCandidateSchedule } from "@pcobooster/planning-center-models/candidate-summary";
import { getInitials } from "@pcobooster/planning-center-models/initials";
import { positionFromLabel } from "@pcobooster/planning-center-models/plan-assignment-labels";
import { preferenceConflicts } from "@pcobooster/planning-center-models/ranking-reasons";
import { songsDoneLabel } from "@pcobooster/planning-center-models/songs-done";
import type { PersonWithAvailability } from "@pcobooster/planning-center-models/types";
import { UserX } from "@pcobooster/ui/icons";

import { SongsDoneSlot } from "@/components/schedule/songs-done-count";
import { TirednessScore } from "@/components/schedule/tiredness-score";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Skeleton } from "@/components/ui/skeleton";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import type { SongsDone } from "@/hooks/use-songs-done";
import { ReplayMask } from "@/lib/replay-mask";

export const PersonAvatar = ({
  person,
  size = "default",
}: {
  person: PersonWithAvailability;
  size?: "default" | "sm";
}) => (
  <Avatar size={size} className="shrink-0 max-[19rem]:hidden">
    <AvatarImage src={person.photoThumbnailUrl ?? undefined} alt="" />
    <AvatarFallback>{getInitials(person.fullName)}</AvatarFallback>
  </Avatar>
);

/** What a plan goes against of what they told Planning Center. */
export const PreferenceConflict = ({ children }: { children: string }) => (
  <span className="text-status-scheduled">{children}</span>
);

/**
 * The one thing worth knowing first: a preference this goes against, a position they are already
 * on, or when they last served.
 */
export const PersonFact = ({
  person,
  dateKey,
}: {
  person: PersonWithAvailability;
  dateKey: string;
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  const [conflict] = preferenceConflicts(person.recommendationReasoning ?? []);
  if (conflict !== undefined) {
    return <PreferenceConflict>{conflict}</PreferenceConflict>;
  }
  const [onPlan] = person.selectedPlanAssignmentLabels ?? [];
  if (onPlan !== undefined) {
    return `also on ${positionFromLabel(onPlan)}`;
  }
  const [fact] = summarizeCandidateSchedule(
    person.frequency,
    new Date(dateKey),
    orgTimeZone
  );
  return fact ?? null;
};

const skeletonRows = ["a", "b", "c", "d"];

export const SeatChoicesSkeleton = () => (
  <div
    className="flex flex-col gap-3 p-3"
    aria-busy
    aria-label="Loading people"
  >
    {skeletonRows.map((row) => (
      <div key={row} className="flex items-center gap-2">
        <Skeleton variant="round" className="size-8 shrink-0" />
        <Skeleton variant="text" className="h-3.5 w-32" />
      </div>
    ))}
  </div>
);

export const SeatChoices = ({
  choices,
  chosenId,
  dateKey,
  songsDone = null,
  onChoose,
  onLeaveOpen,
}: {
  chosenId: string | null;
  choices: readonly PersonWithAvailability[];
  dateKey: string;
  /** What each has done of the plan's songs, where that matters. */
  songsDone?: SongsDone | null;
  onChoose: (personId: string) => void;
  /** Offers to leave the seat open. */
  onLeaveOpen?: () => void;
}) => {
  const touchScreen = useMediaQuery("(pointer: coarse)");
  return (
    <Command>
      {/* The list often arrives after its popover opened, when focus already went elsewhere. */}
      <CommandInput placeholder="Search people" autoFocus={!touchScreen} />
      <CommandList>
        <CommandEmpty>No one free</CommandEmpty>
        <CommandGroup>
          {choices.map((person) => (
            <CommandItem
              key={person.id}
              // The value is written to the page unmasked, so names go in the keywords.
              value={person.id}
              keywords={[person.fullName]}
              data-checked={
                chosenId === null ? undefined : person.id === chosenId
              }
              onSelect={() => {
                onChoose(person.id);
              }}
            >
              <PersonAvatar person={person} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate">
                  <ReplayMask>{person.fullName}</ReplayMask>
                </span>
                <span className="text-muted-foreground truncate text-xs font-normal">
                  <PersonFact person={person} dateKey={dateKey} />
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end">
                {person.tiredness === undefined ? null : (
                  <TirednessScore tiredness={person.tiredness} />
                )}
                {songsDone === null ? null : (
                  <span className="text-muted-foreground flex h-4 min-w-18 justify-end text-xs font-normal tabular-nums">
                    <SongsDoneSlot personId={person.id} songsDone={songsDone}>
                      {songsDoneLabel}
                    </SongsDoneSlot>
                  </span>
                )}
              </span>
            </CommandItem>
          ))}
          {onLeaveOpen === undefined ? null : (
            <CommandItem value="Leave open" onSelect={onLeaveOpen}>
              <span className="flex size-8 shrink-0 items-center justify-center">
                <UserX aria-hidden />
              </span>
              Leave open
            </CommandItem>
          )}
        </CommandGroup>
      </CommandList>
    </Command>
  );
};
