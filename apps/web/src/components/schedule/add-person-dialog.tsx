import { useQueryClient } from "@tanstack/react-query";

import { PickerChoices } from "@/components/schedule/seat-picker";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog";
import { addWithUndo } from "@/lib/schedule/add-with-undo";
import type { PickerSeat } from "@/lib/schedule/seat-people";

/** The people who could join a position, best first, whether or not it has a spot open. */
export const AddPersonDialog = ({
  open,
  onOpenChange,
  seat,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  seat: PickerSeat;
}) => {
  const queryClient = useQueryClient();
  const { serviceTypeId, planId, position } = seat;
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent desktopClassName="sm:max-w-sm">
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>Add to {position.name}</ResponsiveDialogTitle>
        </ResponsiveDialogHeader>
        <div className="max-md:px-1 md:-mx-3 md:-mt-3 md:-mb-3">
          {/* The list fills its parent, so this one is only as tall as the list. */}
          <div>
            <PickerChoices
              seat={seat}
              onChoose={(person) => {
                onOpenChange(false);
                void addWithUndo(
                  queryClient,
                  {
                    slot: {
                      serviceTypeId,
                      planId,
                      teamId: position.teamId,
                      teamName: position.teamName ?? "",
                      positionId: position.id,
                      positionName: position.name,
                    },
                    person,
                  },
                  false
                );
              }}
            />
          </div>
        </div>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};
