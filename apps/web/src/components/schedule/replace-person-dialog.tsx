import type {
  FilledPositionPerson,
  PersonWithAvailability,
} from "@pcobooster/planning-center-models/types";
import { useQueryClient } from "@tanstack/react-query";

import { PickerChoices } from "@/components/schedule/seat-picker";
import type { PickerSeat } from "@/components/schedule/seat-picker";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog";
import { ReplayMask } from "@/lib/replay-mask";
import { addWithUndo } from "@/lib/schedule/add-with-undo";
import { replaceWithUndo } from "@/lib/schedule/unschedule-with-undo";

/** The people who could take someone's place, best first; one tap swaps them. */
export const ReplacePersonDialog = ({
  open,
  onOpenChange,
  person,
  seat,
  onReplace,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  person: Pick<FilledPositionPerson, "name" | "personId"> & {
    /** Null once they declined, so there is nobody to take off. */
    planPersonId: string | null;
  };
  seat: PickerSeat;
  onReplace?: (replacement: PersonWithAvailability) => void;
}) => {
  const queryClient = useQueryClient();
  const { serviceTypeId, planId, position } = seat;
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent desktopClassName="sm:max-w-sm">
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>
            Replace <ReplayMask>{person.name}</ReplayMask>
          </ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            {position.name}
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <div className="max-md:px-1 md:-mx-3 md:-mt-3 md:-mb-3">
          <PickerChoices
            seat={seat}
            onChoose={(replacement) => {
              onOpenChange(false);
              onReplace?.(replacement);
              const input = {
                slot: {
                  serviceTypeId,
                  planId,
                  teamId: position.teamId,
                  teamName: position.teamName ?? "",
                  positionId: position.id,
                  positionName: position.name,
                },
                person: replacement,
              };
              if (person.planPersonId === null) {
                void addWithUndo(queryClient, input, true);
                return;
              }
              replaceWithUndo(
                queryClient,
                {
                  ...input,
                  replaced: {
                    planPersonId: person.planPersonId,
                    personId: person.personId ?? undefined,
                  },
                },
                person.name
              );
            }}
          />
        </div>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};
