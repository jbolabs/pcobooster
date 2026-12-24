import { summarizeCandidateSchedule } from "@pcobooster/planning-center-models/candidate-summary";
import { getInitials } from "@pcobooster/planning-center-models/initials";
import { preferenceConflicts } from "@pcobooster/planning-center-models/ranking-reasons";
import type { PersonWithAvailability } from "@pcobooster/planning-center-models/types";
import { UserX } from "lucide-react";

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
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { ReplayMask } from "@/lib/replay-mask";

export const PersonAvatar = ({
  person,
  size = "default",
}: {
  person: PersonWithAvailability;
  size?: "default" | "sm";
}) => (
  <Avatar size={size} className="shrink-0">
    <AvatarImage src={person.photoThumbnailUrl ?? undefined} alt="" />
    <AvatarFallback>{getInitials(person.fullName)}</AvatarFallback>
  </Avatar>
);

/** The one thing worth knowing first: a preference this goes against, or when they last served. */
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
    return <span className="text-status-scheduled">{conflict}</span>;
  }
  const [fact] = summarizeCandidateSchedule(
    person.frequency,
    new Date(dateKey),
    orgTimeZone
  );
  return fact ?? null;
};

export const SeatChoices = ({
  choices,
  chosenId,
  dateKey,
  onChoose,
}: {
  chosenId: string | null;
  choices: readonly PersonWithAvailability[];
  dateKey: string;
  onChoose: (personId: string | null) => void;
}) => (
  <Command>
    <CommandInput placeholder="Search people" />
    <CommandList>
      <CommandEmpty>No one free</CommandEmpty>
      <CommandGroup>
        {choices.map((person) => (
          <CommandItem
            key={person.id}
            value={`${person.fullName} ${person.id}`}
            data-checked={person.id === chosenId}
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
            {person.tiredness === undefined ? null : (
              <TirednessScore tiredness={person.tiredness} />
            )}
          </CommandItem>
        ))}
        <CommandItem
          value="Leave open"
          onSelect={() => {
            onChoose(null);
          }}
        >
          <span className="flex size-8 shrink-0 items-center justify-center">
            <UserX aria-hidden />
          </span>
          Leave open
        </CommandItem>
      </CommandGroup>
    </CommandList>
  </Command>
);
