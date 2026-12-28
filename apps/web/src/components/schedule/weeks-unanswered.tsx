import { getInitials } from "@pcobooster/planning-center-models/initials";
import {
  askedLabel,
  unansweredPeople,
} from "@pcobooster/planning-center-models/people-to-check";
import type {
  UnansweredPerson,
  UnansweredRequest,
} from "@pcobooster/planning-center-models/people-to-check";
import { unansweredText } from "@pcobooster/planning-center-models/unanswered-text";
import { Check, Copy } from "@pcobooster/ui/icons";
import { useQueryClient } from "@tanstack/react-query";
import type { ComponentProps } from "react";

import { getPlanPersonStatusMeta } from "@/components/schedule/plan-person-status";
import { ScheduleStatusDot } from "@/components/schedule/status-dot";
import { WeeksPersonMenu } from "@/components/schedule/weeks-person-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Panel, PanelBody, PanelHeading } from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { useCopyText } from "@/hooks/use-copy-text";
import { useOrganizationTimeZone } from "@/hooks/use-organization-timezone";
import { usePlanControls } from "@/hooks/use-planning-center-access";
import type { WeekPlan } from "@/hooks/use-weeks";
import { ReplayMask } from "@/lib/replay-mask";
import { answerAllWithUndo } from "@/lib/schedule/answer-all";

interface Week {
  readonly dateKey: string;
  readonly label: string;
}

/** Records one answer to everything someone was asked, as when they said yes in person. */
const AnswerAll = ({
  serviceTypeId,
  requests,
  name,
}: {
  serviceTypeId: string;
  requests: readonly UnansweredRequest[];
  name: string;
}) => {
  const queryClient = useQueryClient();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button type="button" variant="ghost" size="sm" />}
      >
        Answer all
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        {(["confirmed", "declined"] as const).map((answer) => {
          const { label, status } = getPlanPersonStatusMeta(answer);
          return (
            <DropdownMenuItem
              key={answer}
              onSelect={() => {
                void answerAllWithUndo(
                  queryClient,
                  { serviceTypeId, requests, name },
                  answer
                );
              }}
            >
              <span className="flex size-3.5 shrink-0 items-center justify-center">
                <ScheduleStatusDot status={status} aria-hidden />
              </span>
              {label}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const PersonRow = ({
  serviceTypeId,
  weekOf,
  waiting: { person, requests },
  isUnsent,
}: {
  serviceTypeId: string;
  weekOf: ReadonlyMap<string, Week>;
  waiting: UnansweredPerson;
  isUnsent: boolean;
}) => {
  const orgTimeZone = useOrganizationTimeZone();
  const { canScheduleTeam } = usePlanControls(serviceTypeId);
  const answerable = requests.filter(({ position }) =>
    canScheduleTeam(position.teamId)
  );
  return (
    <li className="flex gap-3 py-2.5 pr-1.5 pl-3.5">
      <Avatar className="max-[19rem]:hidden">
        <AvatarImage src={person.photoThumbnailUrl ?? undefined} alt="" />
        <AvatarFallback>{getInitials(person.name)}</AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex min-h-8 items-center justify-between gap-3 text-sm font-medium">
          <ReplayMask>{person.name}</ReplayMask>
          {answerable.length < 2 ? null : (
            <AnswerAll
              serviceTypeId={serviceTypeId}
              requests={answerable}
              name={person.name}
            />
          )}
        </div>
        <ul>
          {requests.map((request) => {
            const week = weekOf.get(request.planId);
            const asked = isUnsent ? null : askedLabel(request, orgTimeZone);
            return (
              <li
                key={request.person.planPersonId}
                className="flex min-h-9 items-center gap-3 pointer-coarse:min-h-11"
              >
                <span className="flex min-w-0 flex-1 text-sm max-md:flex-col max-md:py-1 md:items-baseline md:gap-2">
                  <span className="shrink-0 tabular-nums md:w-24">
                    {week?.label}
                  </span>
                  <span className="text-muted-foreground min-w-0">
                    {request.position.name}
                    {asked === null ? null : ` · ${asked}`}
                  </span>
                </span>
                {canScheduleTeam(request.position.teamId) ? (
                  <WeeksPersonMenu
                    serviceTypeId={serviceTypeId}
                    planId={request.planId}
                    dateKey={week?.dateKey ?? null}
                    position={request.position}
                    person={request.person}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
    </li>
  );
};

/** Copies who to chase and for what, ready for a message. */
const CopyUnanswered = ({ text }: { text: string }) => {
  const { copied, copy } = useCopyText("Your browser blocked copying.");
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={() => {
        void copy(text);
      }}
    >
      {copied ? <Check /> : <Copy />}
      <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
    </Button>
  );
};

const PeoplePanel = ({
  people,
  isUnsent = false,
  ...row
}: Omit<ComponentProps<typeof PersonRow>, "waiting" | "isUnsent"> & {
  people: readonly UnansweredPerson[];
  /** Planning Center hasn’t told them yet, so there is no answer to chase. */
  isUnsent?: boolean;
}) => {
  const isOne = people.length === 1;
  const verb = isUnsent ? "been notified" : "responded";
  return (
    <Panel className="w-full">
      <PanelHeading
        title={`${isOne ? "1 person hasn’t" : `${people.length} people haven’t`} ${verb}`}
        action={
          isUnsent ? null : (
            <CopyUnanswered
              text={unansweredText(
                people,
                (planId) => row.weekOf.get(planId)?.label ?? ""
              )}
            />
          )
        }
      />
      <PanelBody render={<ul />}>
        {people.map((waiting) => (
          <PersonRow
            key={waiting.key}
            waiting={waiting}
            isUnsent={isUnsent}
            {...row}
          />
        ))}
      </PanelBody>
    </Panel>
  );
};

/** Everyone still to answer in the coming weeks, once each, with every date they were asked for. */
export const WeeksUnanswered = ({
  serviceTypeId,
  weeks,
  dateLabels,
  isPending,
}: {
  serviceTypeId: string;
  weeks: readonly WeekPlan[];
  /** One for each week, in the same order. */
  dateLabels: readonly string[];
  /** Whether the plans themselves are still loading. */
  isPending: boolean;
}) => {
  const isLoading =
    isPending ||
    weeks.some(({ groups, failed }) => groups === undefined && !failed);
  if (isLoading) {
    return (
      <Panel className="w-full max-w-2xl">
        <PanelHeading
          title={<Skeleton variant="text" className="h-3.5 w-40" />}
        />
      </Panel>
    );
  }
  const { asked, unsent } = unansweredPeople(
    weeks.map(({ plan, groups }) => ({ planId: plan.id, groups: groups ?? [] }))
  );
  if (asked.length === 0 && unsent.length === 0) {
    // With a week missing, nobody can say that everyone has answered.
    return weeks.some(({ failed }) => failed) ? null : (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>
            {weeks.length === 0
              ? "No upcoming plans"
              : "Everyone has responded"}
          </EmptyTitle>
        </EmptyHeader>
      </Empty>
    );
  }
  const weekOf = new Map(
    weeks.map(({ plan, dateKey }, index): [string, Week] => [
      plan.id,
      { dateKey, label: dateLabels[index] ?? "" },
    ])
  );
  const row = { serviceTypeId, weekOf };
  return (
    <div className="flex max-w-2xl flex-col gap-4">
      {asked.length === 0 ? null : <PeoplePanel people={asked} {...row} />}
      {unsent.length === 0 ? null : (
        <PeoplePanel people={unsent} isUnsent {...row} />
      )}
    </div>
  );
};
