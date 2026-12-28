import { isQueryFresh, speculativeQuery } from "@pcobooster/client/query";
import type { PlanFile } from "@pcobooster/contracts/http/plan-files";
import {
  adjacentStep,
  NO_SONG_PRACTICE,
  resolvePracticeItem,
  stepPosition,
} from "@pcobooster/planning-center-models/practice";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import {
  ChevronLeft,
  ChevronRight,
  ListMusic,
  Maximize,
} from "@pcobooster/ui/icons";
import { useHotkey } from "@tanstack/react-hotkeys";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";

import { HotkeyChord } from "@/components/hotkey-chord";
import { PracticeSetlist } from "@/components/practice/practice-setlist";
import { PracticeStage } from "@/components/practice/practice-stage";
import { StageView } from "@/components/practice/stage-view";
import { QueryDataBoundary } from "@/components/query-data-boundary";
import { PracticeTabSkeleton } from "@/components/schedule/schedule-skeletons";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { HoverLabel } from "@/components/ui/hover-card";
import { useAllPlanFiles } from "@/hooks/use-all-plan-files";
import {
  createChordChartPdfQueryOptions,
  createChordChartSongQueryOptions,
} from "@/hooks/use-chord-chart-song";
import { useIntentPrefetch } from "@/hooks/use-intent-prefetch";
import { usePlanItems } from "@/hooks/use-plan-items";
import { usePracticeClick } from "@/hooks/use-practice-click";
import { usePracticePrefs } from "@/hooks/use-practice-prefs";
import { useVoiceParts } from "@/hooks/use-voice-parts";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { practiceBinding } from "@/lib/app-hotkeys";
import { arrangementWithChart, chartView } from "@/lib/practice";

const PLAN_VIEW_ROUTE = "/_app/services/$serviceTypeId/plans/$planId/$view";

interface StepTarget {
  readonly item: PlanItem;
  readonly songId: string;
}

/**
 * Warms the song a Next, Previous, or setlist press would open, once the pointer rests on it:
 * its chart text, then Planning Center's PDF when that is what the stage would show.
 */
const useStepPrefetch = () => {
  const queryClient = useQueryClient();
  const [prefs] = usePracticePrefs();
  const pdfOptions = ({ item, songId }: StepTarget) => {
    const arrangement = arrangementWithChart(
      queryClient.getQueryData(
        createChordChartSongQueryOptions(songId).queryKey
      ),
      item
    );
    if (arrangement === null) {
      return null;
    }
    const song = prefs.songs[arrangement.id] ?? NO_SONG_PRACTICE;
    const view = chartView({
      mode: prefs.mode,
      keys: arrangement.keys,
      planKeyId: item.key?.id ?? null,
      chosenKey: song.key,
      capo: song.capo,
      instrument: prefs.instrument,
    });
    return view.kind === "text"
      ? null
      : createChordChartPdfQueryOptions({
          songId,
          arrangementId: arrangement.id,
          keyId: view.keyId,
          updatedAt: arrangement.updatedAt,
        });
  };
  return useIntentPrefetch<StepTarget>({
    keyOf: ({ item }) => item.id,
    isFresh: (target) => {
      const song = createChordChartSongQueryOptions(target.songId);
      const pdf = pdfOptions(target);
      return (
        isQueryFresh(queryClient, song.queryKey, song.staleTime) &&
        (pdf === null || isQueryFresh(queryClient, pdf.queryKey, pdf.staleTime))
      );
    },
    prefetch: async (target) => {
      await queryClient.query(
        speculativeQuery(createChordChartSongQueryOptions(target.songId))
      );
      const pdf = pdfOptions(target);
      if (pdf !== null) {
        await queryClient.query(speculativeQuery(pdf));
      }
    },
  });
};

const StepButton = ({
  direction,
  target,
  onSelect,
  intentProps,
}: {
  direction: "previous" | "next";
  target: PlanItem | null;
  onSelect: (item: PlanItem) => void;
  intentProps: ReturnType<
    ReturnType<typeof useStepPrefetch>["getIntentProps"]
  > | null;
}) => {
  const Icon = direction === "next" ? ChevronRight : ChevronLeft;
  const label = direction === "next" ? "Next song" : "Previous song";
  const shortcut = direction === "next" ? "practice.next" : "practice.previous";
  const binding = practiceBinding(shortcut);
  return (
    <HoverLabel
      label={
        <span className="flex items-center gap-2">
          {target === null ? label : `${label}: ${target.title}`}
          <HotkeyChord binding={binding} id={shortcut} />
        </span>
      }
      side="top"
      trigger={
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={target === null ? label : `${label}: ${target.title}`}
          disabled={target === null}
          onClick={() => {
            if (target !== null) {
              onSelect(target);
            }
          }}
          {...intentProps}
        />
      }
    >
      <Icon />
    </HoverLabel>
  );
};

const EmptyPlan = ({
  serviceTypeId,
  planId,
}: {
  serviceTypeId: string;
  planId: string;
}) => (
  <Empty>
    <EmptyHeader>
      <EmptyMedia variant="icon">
        <ListMusic />
      </EmptyMedia>
      <EmptyTitle>No songs yet</EmptyTitle>
    </EmptyHeader>
    <Link
      to="/services/$serviceTypeId/plans/$planId/$view"
      params={{ serviceTypeId, planId, view: "plan" }}
      className={buttonVariants({ variant: "outline" })}
    >
      Open Plan
    </Link>
  </Empty>
);

/**
 * Practice: step through the plan's songs to rehearse. The setlist sits on the left on wide
 * screens (a drawer on phones); the stage shows the song's chart in any key or capo, its
 * chart files and videos, and a player for its recordings. The item is in the URL, so a link
 * or a reload opens the same song.
 */
export const PracticeTab = ({
  serviceTypeId,
  planId,
}: {
  serviceTypeId: string;
  planId: string;
}) => {
  const itemsQuery = usePlanItems(serviceTypeId, planId);
  const planFiles = useAllPlanFiles(serviceTypeId, planId);
  const voices = useVoiceParts(planId, planFiles.files);
  const [lastTrack, setLastTrack] = useState<PlanFile>();
  const { item: itemId } = useSearch({ from: PLAN_VIEW_ROUTE });
  const navigate = useNavigate();
  const [setlistOpen, setSetlistOpen] = useState(false);
  const [stageOpen, setStageOpen] = useState(false);
  const { getIntentProps } = useStepPrefetch();
  // A chart on a music stand is read for minutes without a touch.
  useWakeLock();

  const items = itemsQuery.data ?? [];
  const current = resolvePracticeItem(items, itemId);
  const click = usePracticeClick(current);
  const previous =
    current === null ? null : adjacentStep(items, current, "previous");
  const next = current === null ? null : adjacentStep(items, current, "next");

  const select = (item: PlanItem) => {
    setSetlistOpen(false);
    void navigate({
      to: "/services/$serviceTypeId/plans/$planId/$view",
      params: { serviceTypeId, planId, view: "practice" },
      search: (search) => ({ ...search, item: item.id }),
      replace: true,
      resetScroll: false,
    });
  };
  const stepTo = (target: PlanItem | null) => () => {
    if (target !== null) {
      select(target);
    }
  };
  useHotkey(practiceBinding("practice.next"), stepTo(next), {
    enabled: next !== null,
    ignoreInputs: true,
  });
  useHotkey(practiceBinding("practice.previous"), stepTo(previous), {
    enabled: previous !== null,
    ignoreInputs: true,
  });

  if (itemsQuery.isPending) {
    return <PracticeTabSkeleton />;
  }
  if (itemsQuery.isError && items.length === 0) {
    return (
      <QueryDataBoundary query={itemsQuery} title="Couldn’t load the plan">
        {null}
      </QueryDataBoundary>
    );
  }
  if (current === null) {
    return <EmptyPlan serviceTypeId={serviceTypeId} planId={planId} />;
  }

  const position = stepPosition(items, current);
  const intentFor = (target: PlanItem | null) =>
    target?.song === null || target?.song === undefined
      ? null
      : getIntentProps({ item: target, songId: target.song.id });
  const setlist = (
    <PracticeSetlist
      serviceTypeId={serviceTypeId}
      planId={planId}
      items={items}
      currentId={current.id}
      onSelect={select}
      intentFor={intentFor}
    />
  );

  return (
    <div className="flex min-h-0 flex-1 gap-3">
      <aside className="-ml-px flex w-60 shrink-0 flex-col overflow-y-auto overscroll-contain px-px pt-1 pb-4 max-lg:hidden">
        {setlist}
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <PracticeStage
          key={current.id}
          serviceTypeId={serviceTypeId}
          planId={planId}
          item={current}
          planFiles={planFiles}
          voices={voices}
          lastTrack={lastTrack}
          onChooseTrack={setLastTrack}
          click={click}
          navigation={
            <div className="flex shrink-0 items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                className="lg:hidden"
                aria-label="Open the setlist"
                onClick={() => {
                  setSetlistOpen(true);
                }}
              >
                <ListMusic />
                {position === null ? null : (
                  <span className="tabular-nums">
                    {position.position}/{position.total}
                  </span>
                )}
              </Button>
              {position === null ? null : (
                <span className="text-muted-foreground px-1 text-xs tabular-nums max-lg:hidden">
                  {position.position} of {position.total}
                </span>
              )}
              <StepButton
                direction="previous"
                target={previous}
                onSelect={select}
                intentProps={intentFor(previous)}
              />
              <StepButton
                direction="next"
                target={next}
                onSelect={select}
                intentProps={intentFor(next)}
              />
              <HoverLabel
                label="Stage view"
                side="top"
                trigger={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Stage view"
                    onClick={() => {
                      setStageOpen(true);
                    }}
                  />
                }
              >
                <Maximize />
              </HoverLabel>
            </div>
          }
        />
      </div>
      <StageView
        open={stageOpen}
        click={click}
        onOpenChange={setStageOpen}
        serviceTypeId={serviceTypeId}
        planId={planId}
        items={items}
        item={current}
        planFiles={planFiles}
        onSelect={select}
      />
      <Drawer open={setlistOpen} onOpenChange={setSetlistOpen}>
        <DrawerContent className="h-[min(40rem,calc(100dvh-5rem))] lg:hidden">
          <DrawerHeader>
            <DrawerTitle>Setlist</DrawerTitle>
            <DrawerDescription className="sr-only">
              Choose a song or item to practice.
            </DrawerDescription>
          </DrawerHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-4 pb-6">
            {setlist}
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
};
