import { getInitials } from "@pcobooster/planning-center-models/initials";
import type { DeclinedPositionPerson } from "@pcobooster/planning-center-models/types";
import { UserPlus } from "@pcobooster/ui/icons";

import { AvatarStatus } from "@/components/schedule/avatar-status";
import { ScarceCoverLine } from "@/components/schedule/scarce-cover-line";
import { SeatPicker } from "@/components/schedule/seat-picker";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ReplayMask } from "@/lib/replay-mask";
import type { PickerSeat } from "@/lib/schedule/seat-people";

type RowSize = "default" | "sm";

/** Someone who said no: still named, crossed out, with room for someone else. */
export const DeclinedPersonContent = ({
  person,
  size = "default",
  replaceable = true,
  cover = null,
}: {
  person: DeclinedPositionPerson;
  size?: RowSize;
  /** Whether pressing the row finds someone else. */
  replaceable?: boolean;
  /** How few people are left to take it. */
  cover?: string | null;
}) => (
  <>
    <AvatarStatus status="declined" size={size}>
      <Avatar size={size}>
        <AvatarImage src={person.photoThumbnailUrl ?? undefined} alt="" />
        <AvatarFallback>{getInitials(person.name)}</AvatarFallback>
      </Avatar>
    </AvatarStatus>
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="text-muted-foreground truncate text-sm line-through">
        <ReplayMask>{person.name}</ReplayMask>
      </span>
      <ScarceCoverLine cover={cover} />
    </span>
    {replaceable ? (
      <UserPlus aria-hidden className="text-status-declined size-4 shrink-0" />
    ) : null}
  </>
);

/** A declined person's row. It opens the people who could cover, best first; one tap adds them. */
export const ReplaceDeclined = ({
  person,
  seat,
  size,
  cover = null,
  className,
}: {
  person: DeclinedPositionPerson;
  seat: PickerSeat;
  size?: RowSize;
  /** How few people are left to take it. */
  cover?: string | null;
  className?: string;
}) => (
  <SeatPicker
    seat={seat}
    title={`Replace on ${seat.position.name}`}
    label={`${seat.position.name}, declined${cover === null ? "" : `, ${cover}`}. Choose a replacement`}
    note={
      person.reason === null ? null : (
        <p className="text-muted-foreground px-3 pb-2 text-sm md:pt-3">
          <ReplayMask>{person.reason}</ReplayMask>
        </p>
      )
    }
    className={className}
  >
    <DeclinedPersonContent person={person} size={size} cover={cover} />
  </SeatPicker>
);
