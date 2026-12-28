import type { ServiceType } from "@pcobooster/planning-center-models/types";
import { Plus } from "@pcobooster/ui/icons";
import { useState } from "react";

import { NewPlanDialog } from "@/components/schedule/new-plan-dialog";
import { Button } from "@/components/ui/button";
import { useEditableServiceTypes } from "@/hooks/use-planning-center-access";

/** Adds a plan, for people whose Planning Center permissions let them. */
export const NewPlanButton = ({
  serviceTypes,
  shownServiceTypeIds,
}: {
  serviceTypes: readonly ServiceType[];
  shownServiceTypeIds: readonly string[];
}) => {
  const [open, setOpen] = useState(false);
  const editable = useEditableServiceTypes(serviceTypes);
  const shownIds = new Set(shownServiceTypeIds);
  const initial = editable.find(({ id }) => shownIds.has(id)) ?? editable[0];
  if (initial === undefined) {
    return null;
  }
  return (
    <>
      <Button
        type="button"
        onClick={() => {
          setOpen(true);
        }}
      >
        <Plus />
        <span className="max-sm:sr-only">New plan</span>
      </Button>
      <NewPlanDialog
        open={open}
        onOpenChange={setOpen}
        serviceTypes={editable}
        initialServiceTypeId={initial.id}
      />
    </>
  );
};
