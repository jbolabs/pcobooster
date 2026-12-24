import { AlreadyScheduled } from "@pcobooster/contracts/faults/already-scheduled";
import { isNonEmptyString } from "@pcobooster/planning-center-models/json";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import type { OptimisticSchedulePerson } from "@/hooks/use-schedule-cache-optimism";
import {
  assignPersonMutationOptions,
  formatScheduleClientError,
} from "@/lib/schedule/plan-person-writes";

interface ScheduleFeedback {
  scope: string;
  success: boolean;
  error: string | null;
}

export const useSchedulePlanPerson = ({
  serviceTypeId,
  planId,
  teamId,
  positionId,
  teamName,
  positionName,
  canSchedule,
  onOptimisticSchedule,
  onScheduleSuccess,
  onScheduleError,
  oneOff = false,
}: {
  serviceTypeId: string | null | undefined;
  planId: string | null | undefined;
  teamId: string | null | undefined;
  positionId: string | null | undefined;
  teamName?: string | null | undefined;
  positionName?: string | null | undefined;
  canSchedule: boolean;
  onOptimisticSchedule?: () => void;
  onScheduleSuccess?: () => void;
  onScheduleError?: (message: string) => void;
  oneOff?: boolean;
}) => {
  const queryClient = useQueryClient();
  const scope = JSON.stringify([serviceTypeId, planId, teamId, positionId]);
  const [feedback, setFeedback] = useState<ScheduleFeedback | null>(null);
  const scheduleSuccess = feedback?.scope === scope && feedback.success;
  const scheduleError = feedback?.scope === scope ? feedback.error : null;
  const setScheduleSuccess = (success: boolean) => {
    setFeedback((current) => ({
      scope,
      success,
      error: current?.scope === scope ? current.error : null,
    }));
  };
  const setScheduleError = (error: string | null) => {
    setFeedback((current) => ({
      scope,
      error,
      success: current?.scope === scope && current.success,
    }));
  };

  const scheduleMutation = useMutation(
    assignPersonMutationOptions(queryClient, {
      onApplied: () => {
        setScheduleSuccess(true);
        onOptimisticSchedule?.();
      },
    })
  );

  const handleSchedule = (person: OptimisticSchedulePerson) => {
    if (
      !isNonEmptyString(serviceTypeId) ||
      !isNonEmptyString(planId) ||
      !isNonEmptyString(teamId) ||
      !isNonEmptyString(positionId) ||
      scheduleMutation.isPending ||
      !canSchedule
    ) {
      return;
    }

    setScheduleError(null);
    const { id, firstName, lastName, fullName, photoUrl, photoThumbnailUrl } =
      person;
    scheduleMutation.mutate(
      {
        slot: {
          serviceTypeId,
          planId,
          teamId,
          positionId,
          teamName,
          positionName,
        },
        person: {
          id,
          firstName,
          lastName,
          fullName,
          photoUrl,
          photoThumbnailUrl,
        },
        oneOff,
      },
      {
        onSuccess: onScheduleSuccess,
        onError: (error) => {
          if (error instanceof AlreadyScheduled) {
            setScheduleSuccess(true);
            onScheduleSuccess?.();
            return;
          }
          setScheduleSuccess(false);
          const message = formatScheduleClientError(error);
          setScheduleError(message);
          onScheduleError?.(message);
        },
      }
    );
  };

  return {
    isScheduling: scheduleMutation.isPending,
    scheduleSuccess,
    scheduleError,
    handleSchedule,
  };
};
