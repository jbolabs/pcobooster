import { NewPlanDialog } from "@/components/schedule/new-plan-dialog";
import { useBrowserStorage } from "@/hooks/use-browser-storage";
import { usePlanRoute } from "@/hooks/use-plan-route";
import { useEditableServiceTypes } from "@/hooks/use-planning-center-access";
import { useServiceTypes } from "@/hooks/use-service-types";
import {
  defaultServiceTypeId,
  readStoredServiceTypeIds,
  SERVICE_TYPE_FILTER_STORAGE_KEY,
} from "@/lib/service-plan-selection";

/** New plan from any page, starting from the service type in view. */
const PaletteNewPlan = ({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const { data: serviceTypes } = useServiceTypes();
  const editable = useEditableServiceTypes(serviceTypes ?? []);
  const planRoute = usePlanRoute();
  const [storedIds] = useBrowserStorage(SERVICE_TYPE_FILTER_STORAGE_KEY);
  const initialServiceTypeId = defaultServiceTypeId(
    editable,
    readStoredServiceTypeIds(storedIds),
    planRoute?.serviceTypeId
  );
  return initialServiceTypeId === undefined ? null : (
    <NewPlanDialog
      open={open}
      onOpenChange={onOpenChange}
      serviceTypes={editable}
      initialServiceTypeId={initialServiceTypeId}
    />
  );
};

// React's lazy loading reads the default export.
export default PaletteNewPlan;
