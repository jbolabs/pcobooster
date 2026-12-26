import type { PeopleDashboardPerson } from "@pcobooster/contracts/http/people-schemas";
import {
  describeTiredness,
  measureTiredness,
  TIREDNESS_LABELS,
  tirednessLevel,
} from "@pcobooster/planning-center-models/tiredness";

import { MetricButton } from "@/components/ui/metric";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";

/** How tired someone is today; pressing it shows the days behind the number. */
export const TirednessMetric = ({
  days,
  teamLoad,
}: {
  days: PeopleDashboardPerson["tirednessDays"];
  /** How their load compares with their team's, when it is heavy. */
  teamLoad: string | null;
}) => {
  const score = measureTiredness(days);
  const reasons = [
    ...describeTiredness(days, "today"),
    ...(teamLoad === null ? [] : [teamLoad]),
  ];
  return (
    <li className="flex min-w-0">
      <ResponsivePopover>
        <ResponsivePopoverTrigger
          render={
            <MetricButton
              label="Tiredness"
              value={`${score} ${TIREDNESS_LABELS[tirednessLevel(score)]}`}
            />
          }
        />
        <ResponsivePopoverContent
          title="Tiredness"
          align="start"
          className="w-auto max-w-80"
        >
          <ul className="flex flex-col gap-1 p-3 text-sm max-md:gap-2 max-md:px-3 max-md:pb-6">
            {reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </ResponsivePopoverContent>
      </ResponsivePopover>
    </li>
  );
};
