import { measureTiredness } from "@pcobooster/planning-center-models/tiredness";
import type { TirednessDay } from "@pcobooster/planning-center-models/tiredness";

import { TirednessMeter } from "../assign/candidate-row";
import { tirednessPresentation } from "../assign/presentation";

/** How tired someone is today, drawn as Assign draws it for a plan's date. */
export const PersonTiredness = ({
  days,
}: {
  days: readonly TirednessDay[];
}) => (
  <TirednessMeter tiredness={tirednessPresentation(measureTiredness(days))} />
);
