import type { PersonPosition } from "@pcobooster/contracts/http/people-schemas";
import { Users } from "lucide-react";

import { InlineRetry } from "@/components/inline-retry";
import { AddPersonPosition } from "@/components/people/add-person-position";
import { PositionEditor } from "@/components/people/position-editor";
import {
  Panel,
  PanelBody,
  PanelHeading,
  PanelSection,
} from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { useCanSchedule } from "@/hooks/use-person-openings";
import {
  isSavingPosition,
  useAddPersonPosition,
  usePersonPositions,
  useRemovePersonPosition,
  useUpdatePersonPosition,
} from "@/hooks/use-person-positions";
import { usePlanControls } from "@/hooks/use-planning-center-access";
import { useServiceTypes } from "@/hooks/use-service-types";
import { readFailureOf } from "@/lib/load-failure";
import { preferenceLabel } from "@/lib/person-positions";

const PositionRow = ({
  personId,
  position,
  canChange,
}: {
  personId: string;
  position: PersonPosition;
  canChange: boolean;
}) => {
  const update = useUpdatePersonPosition(personId);
  const remove = useRemovePersonPosition(personId);
  return (
    <li className="flex min-h-8 items-center justify-between gap-3">
      <span className="min-w-0 font-medium wrap-break-word">
        {position.positionName}
      </span>
      {canChange ? (
        <PositionEditor
          position={position}
          disabled={isSavingPosition(position)}
          onChange={(preference) => {
            update.mutate({ assignmentId: position.id, preference });
          }}
          onRemove={() => {
            remove(position);
          }}
        />
      ) : (
        <span className="text-right">
          {preferenceLabel(
            position.schedulePreference,
            position.preferredWeeks
          )}
        </span>
      )}
    </li>
  );
};

const TeamPositions = ({
  personId,
  team,
  positions,
  canSchedule,
  serviceTypeName,
}: {
  personId: string;
  team: PersonPosition;
  positions: readonly PersonPosition[];
  canSchedule: boolean;
  serviceTypeName: string | undefined;
}) => {
  const { canScheduleTeam } = usePlanControls(team.serviceTypeId);
  return (
    <PanelSection>
      <h3 className="text-muted-foreground wrap-break-word">
        {team.teamName}
        {serviceTypeName === undefined ? null : ` · ${serviceTypeName}`}
      </h3>
      <ul className="flex flex-col gap-1">
        {positions.map((position) => (
          <PositionRow
            key={position.positionId}
            personId={personId}
            position={position}
            canChange={canSchedule && canScheduleTeam(team.teamId)}
          />
        ))}
      </ul>
    </PanelSection>
  );
};

const PositionList = ({
  personId,
  canSchedule,
}: {
  personId: string;
  canSchedule: boolean;
}) => {
  const query = usePersonPositions(personId);
  const { data: serviceTypes = [] } = useServiceTypes();
  const failure = readFailureOf([query]);
  if (failure !== null) {
    return (
      <PanelSection>
        <InlineRetry label="Couldn’t load positions." failure={failure} />
      </PanelSection>
    );
  }
  if (query.data === undefined) {
    return (
      <PanelSection>
        <Skeleton variant="control" className="h-9" />
      </PanelSection>
    );
  }
  if (query.data.length === 0) {
    return (
      <PanelSection>
        <p className="text-muted-foreground">None yet.</p>
      </PanelSection>
    );
  }
  return [...Map.groupBy(query.data, ({ teamId }) => teamId)].map(
    ([teamId, positions]) => (
      <TeamPositions
        key={teamId}
        personId={personId}
        team={positions[0]}
        positions={positions}
        canSchedule={canSchedule}
        // With one service type, its name says nothing.
        serviceTypeName={
          serviceTypes.length > 1
            ? serviceTypes.find(({ id }) => id === positions[0].serviceTypeId)
                ?.name
            : undefined
        }
      />
    )
  );
};

/** What someone can be scheduled for, and how often. */
export const PersonPositions = ({ personId }: { personId: string }) => {
  const canSchedule = useCanSchedule();
  const { data: positions } = usePersonPositions(personId);
  const { data: serviceTypes = [] } = useServiceTypes();
  const add = useAddPersonPosition(personId);
  const firstServiceTypeId =
    positions?.[0]?.serviceTypeId ?? serviceTypes[0]?.id;
  return (
    <Panel>
      <PanelHeading
        icon={<Users />}
        title="Positions"
        action={
          canSchedule &&
          positions !== undefined &&
          firstServiceTypeId !== undefined ? (
            <AddPersonPosition
              serviceTypes={serviceTypes}
              firstServiceTypeId={firstServiceTypeId}
              heldIds={new Set(positions.map(({ positionId }) => positionId))}
              onChoose={(position) => {
                add.mutate(position);
              }}
            />
          ) : undefined
        }
      />
      <PanelBody>
        <PositionList personId={personId} canSchedule={canSchedule} />
      </PanelBody>
    </Panel>
  );
};
