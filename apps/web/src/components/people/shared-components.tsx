import type {
  PeopleDashboardMonthDay,
  PeopleDashboardRosterPerson,
} from "@pcobooster/contracts/http/people-schemas";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { commitmentDotClassName } from "@/components/people/calendar";
import type { CommitmentDot } from "@/components/people/calendar";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Item } from "@/components/ui/item";
import type { GetIntentPrefetchProps } from "@/hooks/use-intent-prefetch";
import { parsePlanRoute } from "@/lib/app-routes";
import { listRowProps } from "@/lib/list-navigation";
import { cn } from "@/lib/utils";

/**
 * The position and service type of a commitment, the service type linking to its plan.
 * `rowLink` stretches the link over its nearest positioned ancestor on touch screens, so a
 * finger can open the plan from anywhere on the row; that row must be `relative`.
 */
export const CommitmentEntryText = ({
  entry,
  rowLink = false,
}: {
  entry: PeopleDashboardMonthDay;
  rowLink?: boolean;
}) => {
  const hasServiceType =
    entry.serviceTypeName !== undefined && entry.serviceTypeName !== "";
  // The API links each commitment to its plan workspace.
  const planRoute =
    entry.planUrl === undefined ? null : parsePlanRoute(entry.planUrl);

  return (
    <>
      {entry.positionName ?? "Scheduled"}
      {hasServiceType ? (
        <>
          {" · "}
          {planRoute ? (
            <Link
              to="/services/$serviceTypeId/plans/$planId/$view"
              params={planRoute}
              className={cn(
                "text-foreground font-medium underline-offset-2 hover:underline",
                rowLink &&
                  "pointer-coarse:after:absolute pointer-coarse:after:inset-0"
              )}
            >
              {entry.serviceTypeName}
            </Link>
          ) : (
            entry.serviceTypeName
          )}
        </>
      ) : null}
    </>
  );
};

export const PersonAvatar = ({
  person,
  size = "sm",
}: {
  person: Pick<
    PeopleDashboardRosterPerson,
    "name" | "initials" | "photoThumbnailUrl"
  >;
  size?: "sm" | "lg";
}) => {
  const hasPhoto =
    person.photoThumbnailUrl !== null && person.photoThumbnailUrl !== "";

  return (
    <Avatar size={size}>
      {hasPhoto ? (
        <AvatarImage
          src={person.photoThumbnailUrl ?? ""}
          alt=""
          className="object-cover"
        />
      ) : null}
      <AvatarFallback>{person.initials}</AvatarFallback>
    </Avatar>
  );
};

const legendLabels: Record<CommitmentDot, string> = {
  confirmed: "Confirmed",
  pending: "Pending",
  rehearsal: "Rehearsal",
};

const ALL_DOTS: readonly CommitmentDot[] = [
  "confirmed",
  "pending",
  "rehearsal",
];

/** A one-line legend for commitment markers, with optional leading notes. */
export const CommitmentLegend = ({
  dots = ALL_DOTS,
  labels = legendLabels,
  children,
  className,
}: {
  dots?: readonly CommitmentDot[];
  /** What each dot means here, when it differs from a single commitment's status. */
  labels?: Record<CommitmentDot, string>;
  children?: ReactNode;
  className?: string;
}) => (
  <p
    className={cn(
      "text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-xs",
      className
    )}
  >
    {children}
    {dots.map((dot) => (
      <span key={dot} className="flex items-center gap-1.5">
        <span
          aria-hidden
          className={cn("size-2 rounded-full", commitmentDotClassName[dot])}
        />
        {labels[dot]}
      </span>
    ))}
  </p>
);

/** A tappable person row that prefetches on intent and opens the person. */
export const PersonRowButton = ({
  person,
  getPersonIntentProps,
  onOpenPerson,
  variant = "default",
  size = "xs",
  className,
  children,
}: {
  person: PeopleDashboardRosterPerson;
  getPersonIntentProps: GetIntentPrefetchProps<PeopleDashboardRosterPerson>;
  onOpenPerson: (person: PeopleDashboardRosterPerson) => void;
  variant?: "default" | "outline" | "muted";
  size?: "default" | "sm" | "xs" | "row" | "flush";
  className?: string;
  children: ReactNode;
}) => (
  <Item
    variant={variant}
    size={size}
    className={className}
    render={<button type="button" aria-label="Open person" {...listRowProps} />}
    {...getPersonIntentProps(person)}
    onClick={() => {
      onOpenPerson(person);
    }}
  >
    {children}
  </Item>
);
