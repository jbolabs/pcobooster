import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { Link } from "@tanstack/react-router";
import { FileMusic } from "lucide-react";

import { LoadErrorPage } from "@/components/load-error";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import type { LoadFailure } from "@/hooks/use-arrangement-chart";
import { useChordChartEditAccess } from "@/hooks/use-chord-chart-access";
import { useFeatureEnabled } from "@/hooks/use-feature-enabled";

/** Opens the item's arrangement in the chart editor, for people who can write one. */
const AddChart = ({ item }: { item: PlanItem }) => {
  const enabled = useFeatureEnabled("chordCharts");
  const canEdit = useChordChartEditAccess() === "editor";
  if (!enabled || !canEdit || item.song === null || item.arrangement === null) {
    return null;
  }
  return (
    <EmptyContent>
      <Button
        variant="outline"
        nativeButton={false}
        render={
          <Link
            to="/songs/$songId/chart"
            params={{ songId: item.song.id }}
            search={{ arrangement: item.arrangement.id, key: item.key?.id }}
          />
        }
      >
        Add chart
      </Button>
    </EmptyContent>
  );
};

/** An item with no chart to show: it has none, or it didn't load. */
export const NoChart = ({
  item,
  failure,
  canAdd = false,
}: {
  item: PlanItem;
  failure: LoadFailure | null;
  /** Offers to write the chart, where leaving for the editor makes sense. */
  canAdd?: boolean;
}) =>
  failure === null ? (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileMusic />
        </EmptyMedia>
        <EmptyTitle>No chart</EmptyTitle>
      </EmptyHeader>
      {canAdd ? <AddChart item={item} /> : null}
    </Empty>
  ) : (
    <LoadErrorPage
      title="Couldn’t load the chart"
      error={failure.error}
      retrying={failure.retrying}
      onRetry={failure.handleRetry}
    />
  );
