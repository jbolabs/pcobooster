import { NotFound } from "@pcobooster/contracts/faults/not-found";
import type { ChordChartArrangement } from "@pcobooster/contracts/http/chord-charts";
import type { PlanFile } from "@pcobooster/contracts/http/plan-files";
import { parseKey } from "@pcobooster/planning-center-models/chord-chart-chords";
import {
  chartSections,
  sectionCode,
  sequenceSections,
} from "@pcobooster/planning-center-models/chord-chart-lines";
import { arrangementLabelOf } from "@pcobooster/planning-center-models/plan-item-labels";
import { formatDuration } from "@pcobooster/planning-center-models/plan-overview";
import {
  isChartMode,
  playedSequence,
  stepTextSize,
} from "@pcobooster/planning-center-models/practice";
import type {
  ChartMode,
  SongPractice,
  TransposingInstrument,
} from "@pcobooster/planning-center-models/practice";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { NotebookText } from "@pcobooster/ui/icons";
import type { ReactNode } from "react";
import { useEffect, useMemo, useRef, useState } from "react";

import { PageScrollArea } from "@/components/page-shell";
import { ChartLookSheet } from "@/components/practice/chart-look-sheet";
import type { CapoControls } from "@/components/practice/chart-look-sheet";
import { NoChart } from "@/components/practice/no-chart";
import { PracticeChart } from "@/components/practice/practice-chart";
import {
  CapoMenu,
  FilesMenu,
  KeyMenu,
  PracticeClickButton,
  TextSizeControl,
} from "@/components/practice/practice-controls";
import { PracticePlayer } from "@/components/practice/practice-player";
import { FilePdfReader } from "@/components/schedule/file-pdf-reader";
import { MissingSections } from "@/components/schedule/missing-sections";
import { PlanFileViewer } from "@/components/schedule/plan-file-viewer";
import { ChartPane } from "@/components/songs/chart-pane";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AllPlanFiles } from "@/hooks/use-all-plan-files";
import { useArrangementChart } from "@/hooks/use-arrangement-chart";
import { useChordChartPdf } from "@/hooks/use-chord-chart-song";
import type { ClickControls } from "@/hooks/use-practice-click";
import { useSeenSong } from "@/hooks/use-seen-songs";
import { useSongPractice } from "@/hooks/use-song-practice";
import type { PlanVoiceParts } from "@/hooks/use-voice-parts";
import { chartView, practiceFiles, readSongChart } from "@/lib/practice";
import type { ChartView, PracticeFiles } from "@/lib/practice";

/** How long a section jumped to stays marked. */
const JUMP_HIGHLIGHT_MS = 1200;

/** What the stage shows: the text chart in a mode, or one of the item's files. */
type Source = ChartMode | `file:${string}`;

const fileSource = (file: PlanFile): Source => `file:${file.id}`;

/** The source to start on: the text chart, else the first chart file, then a video. */
const defaultSource = (
  hasChart: boolean,
  mode: ChartMode,
  files: PracticeFiles
): Source | null => {
  if (hasChart) {
    return mode;
  }
  const first = files.charts[0] ?? files.videos[0];
  return first === undefined ? null : fileSource(first);
};

const allFiles = (files: PracticeFiles): readonly PlanFile[] => [
  ...files.charts,
  ...files.videos,
  ...files.other,
];

/** Jumps the chart to a section and marks it for a moment. */
const useSectionJump = () => {
  const sections = useRef(new Map<number, HTMLElement>());
  const [highlighted, setHighlighted] = useState<number | null>(null);
  const timer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) {
        window.clearTimeout(timer.current);
      }
    },
    []
  );
  const sectionRef = (index: number) => (element: HTMLElement | null) => {
    if (element === null) {
      sections.current.delete(index);
    } else {
      sections.current.set(index, element);
    }
  };
  const jump = (index: number) => {
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    sections.current.get(index)?.scrollIntoView({
      block: "start",
      behavior: reduceMotion ? "auto" : "smooth",
    });
    setHighlighted(index);
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
    }
    timer.current = window.setTimeout(() => {
      setHighlighted(null);
    }, JUMP_HIGHLIGHT_MS);
  };
  return { sectionRef, jump, highlighted };
};

/**
 * The song's order of sections. Entries the chart has a heading for jump to it; the rest read
 * as the roadmap only.
 */
const SequenceStrip = ({
  sequence,
  targets,
  onJump,
}: {
  sequence: readonly string[];
  targets: readonly number[];
  onJump: (index: number) => void;
}) => {
  if (sequence.length === 0) {
    return null;
  }
  return (
    <ol aria-label="Sequence" className="flex flex-wrap items-center gap-1">
      {sequence.map((label, position) => {
        const index = targets[position] ?? -1;
        const code = sectionCode(label);
        return (
          // Sequence entries repeat (a chorus several times); their place is their identity.
          <li key={`${label}-${String(position)}`}>
            {index === -1 ? (
              <span
                title={label}
                className="text-muted-foreground inline-flex h-6 min-w-6 items-center justify-center px-1 text-xs font-medium"
              >
                {code}
              </span>
            ) : (
              <Button
                variant="outline"
                size="xs"
                className="min-w-7"
                aria-label={`Jump to ${label}`}
                onClick={() => {
                  onJump(index);
                }}
              >
                {code}
              </Button>
            )}
          </li>
        );
      })}
    </ol>
  );
};

const ChartSkeleton = () => (
  <div className="flex flex-col gap-3 py-2" aria-hidden>
    <Skeleton variant="text" className="h-3 w-20" />
    <Skeleton variant="text" className="h-4 w-64" />
    <Skeleton variant="text" className="h-4 w-56" />
    <Skeleton variant="text" className="h-4 w-60" />
    <Skeleton variant="text" className="mt-4 h-3 w-16" />
    <Skeleton variant="text" className="h-4 w-52" />
    <Skeleton variant="text" className="h-4 w-64" />
  </div>
);

const songMeta = (item: PlanItem): string =>
  [
    arrangementLabelOf(item),
    item.length === null ? null : formatDuration(item.length),
  ]
    .filter((part) => part !== undefined && part !== null && part !== "")
    .join(" · ");

/** Why the chart is drawn as text instead of Planning Center's PDF. */
type TextReason =
  | "capo"
  | "instrument"
  | "key"
  | "numbers"
  | "no-lyric-sheet"
  | "failed";

const RENDER_FAILED_NOTE = "Planning Center couldn’t render this chart.";

/** The chart drawn from its Lyrics & Chords text, in any key and fingered for a capo. */
const TextChart = ({
  arrangement,
  item,
  song,
  instrument,
  mode,
  textSize,
  jump,
  reason,
}: {
  arrangement: ChordChartArrangement;
  item: PlanItem;
  song: SongPractice;
  instrument: TransposingInstrument | undefined;
  mode: ChartMode;
  textSize: Parameters<typeof PracticeChart>[0]["textSize"];
  jump: ReturnType<typeof useSectionJump>;
  reason: TextReason;
}) => {
  const reading = readSongChart({ arrangement, item, song, instrument, mode });
  const sections = chartSections(reading.lines);
  const sequence = playedSequence(item);
  const note =
    reading.note ?? (reason === "failed" ? RENDER_FAILED_NOTE : null);
  return (
    <div className="flex flex-col gap-4">
      <SequenceStrip
        sequence={sequence}
        targets={sequenceSections(sections, sequence)}
        onJump={(index) => {
          jump.jump(index);
        }}
      />
      {note === null ? null : (
        <p className="text-muted-foreground text-xs">{note}</p>
      )}
      <PracticeChart
        sections={sections}
        textSize={textSize}
        highlighted={jump.highlighted}
        sectionRef={jump.sectionRef}
      />
    </div>
  );
};

/** What the chart area ends up showing once Planning Center has answered for its PDF. */
type ResolvedChart =
  | {
      readonly kind: "pdf";
      readonly data: string | null;
      readonly keyId: string | null;
    }
  | { readonly kind: "text"; readonly reason: TextReason };

/**
 * Planning Center's PDF for the chosen view, falling back to the text chart when it has none
 * (404) or can't render one. Null when the arrangement's text chart isn't on screen.
 */
const useResolvedChart = (
  view: ChartView | null,
  arrangement: ChordChartArrangement | null,
  item: PlanItem
): ResolvedChart | null => {
  const keyId = view?.kind === "pdf" ? view.keyId : null;
  const pdf = useChordChartPdf(
    {
      songId: item.song?.id ?? "",
      arrangementId: arrangement?.id ?? "",
      keyId,
      updatedAt: arrangement?.updatedAt ?? null,
    },
    { enabled: view?.kind === "pdf" && arrangement !== null }
  );
  if (view === null) {
    return null;
  }
  if (view.kind === "text") {
    return { kind: "text", reason: view.reason };
  }
  if (pdf.isError) {
    if (!(pdf.error instanceof NotFound)) {
      return { kind: "text", reason: "failed" };
    }
    return { kind: "text", reason: keyId === null ? "no-lyric-sheet" : "key" };
  }
  return { kind: "pdf", data: pdf.data?.data ?? null, keyId };
};

/** A PDF or file fills the pane and scrolls and zooms inside itself, not with the page. */
const StagePanel = ({ children }: { children: ReactNode }) => (
  <div className="flex min-h-[70dvh] flex-1 flex-col md:min-h-0">
    {children}
  </div>
);

/** Planning Center's own PDF of the chart. Services prints the song's order in its header. */
const ChartPdf = ({
  data,
  keyId,
}: {
  data: string | null;
  keyId: string | null;
}) => (
  <StagePanel>
    {data === null ? (
      <div className="text-muted-foreground flex flex-1 items-center justify-center gap-2 text-sm">
        <Spinner /> Loading chart…
      </div>
    ) : (
      <FilePdfReader key={keyId ?? "lyrics"} data={data} />
    )}
  </StagePanel>
);

/** The key the song is practiced in, as heard. */
const soundingKey = (
  item: PlanItem,
  arrangement: ChordChartArrangement,
  song: SongPractice
) =>
  parseKey(song.key) ??
  parseKey(item.key?.startingKey) ??
  parseKey(arrangement.chordChartKey);

/** The key and what the chart is written for, shown only while the text chart is up in chords. */
const KeyControl = ({
  item,
  arrangement,
  song,
  onSong,
  instrument,
  onInstrument,
}: {
  item: PlanItem;
  arrangement: ChordChartArrangement;
  song: SongPractice;
  onSong: (song: SongPractice) => void;
  instrument: TransposingInstrument | undefined;
  onInstrument: (instrument: TransposingInstrument | undefined) => void;
}) => {
  const written = parseKey(arrangement.chordChartKey);
  const sounding = soundingKey(item, arrangement, song);
  return sounding === null ? null : (
    <KeyMenu
      sounding={sounding}
      planKey={item.key?.startingKey ?? written?.name ?? null}
      renderedKeys={arrangement.keys.flatMap((key) =>
        key.startingKey === null ? [] : [key.startingKey]
      )}
      chosen={song.key}
      onChoose={(key) => {
        onSong({ ...song, key });
      }}
      instrument={written === null ? undefined : instrument}
      onInstrument={written === null ? undefined : onInstrument}
    />
  );
};

/** What the stage shows, starting from the text chart or the first file, until one is chosen. */
const useStageSource = (
  chart: { readonly hasChart: boolean; readonly loading: boolean },
  mode: ChartMode,
  files: PracticeFiles
) => {
  const [chosen, setChosen] = useState<Source | null>(null);
  // Until the text chart is known, nothing opens: a file opened meanwhile records a view.
  const fallback = chart.loading
    ? null
    : defaultSource(chart.hasChart, mode, files);
  const source = chosen ?? fallback;
  const { hasChart } = chart;
  const shownFile =
    source?.startsWith("file:") === true
      ? (allFiles(files).find((file) => fileSource(file) === source) ?? null)
      : null;
  const textMode: ChartMode | null =
    hasChart && isChartMode(source) ? source : null;
  return { source, chosen, setChosen, shownFile, textMode };
};

/** The item's notes from the plan, over the chart they are about. */
const ItemNotes = ({ notes }: { notes: string }) =>
  notes.trim() === "" ? null : (
    <div className="flex max-h-24 shrink-0 gap-2 overflow-y-auto overscroll-contain px-3 py-2 text-sm">
      <span className="flex h-lh shrink-0 items-center">
        <NotebookText
          aria-label="Notes"
          className="text-muted-foreground size-4"
        />
      </span>
      <p className="min-w-0 whitespace-pre-line">{notes}</p>
    </div>
  );

const StageTitle = ({
  item,
  change,
  navigation,
}: {
  item: PlanItem;
  /** "Now in A, was G", when it changed since the person last looked. */
  change: string | null;
  navigation: ReactNode;
}) => {
  const meta = songMeta(item);
  return (
    <header className="flex min-h-8 shrink-0 items-center gap-2 max-[19rem]:flex-wrap">
      <div className="label-inset-card min-w-0 flex-1 max-[19rem]:basis-full">
        <div className="flex items-baseline gap-2">
          <h2 className="truncate text-lg font-semibold tracking-tight">
            {item.title}
          </h2>
          {meta === "" ? null : (
            <p className="text-muted-foreground shrink-0 truncate text-sm max-md:hidden">
              {meta}
            </p>
          )}
        </div>
        {/* Beside the stage, the setlist says it. */}
        {change === null ? null : (
          <p className="text-status-scheduled text-xs lg:hidden">{change}</p>
        )}
      </div>
      {navigation}
    </header>
  );
};

/**
 * The stage under its tools: text scrolls inside the pane (with the window on phones), while a
 * PDF or file fills the pane and scrolls and zooms inside itself.
 */
const StageBody = ({
  serviceTypeId,
  planId,
  item,
  song,
  instrument,
  chart,
  stage,
  resolved,
  textSize,
  jump,
  planFiles,
}: {
  serviceTypeId: string;
  planId: string;
  item: PlanItem;
  song: SongPractice;
  instrument: TransposingInstrument | undefined;
  chart: ReturnType<typeof useArrangementChart>;
  stage: ReturnType<typeof useStageSource>;
  resolved: ResolvedChart | null;
  textSize: Parameters<typeof PracticeChart>[0]["textSize"];
  jump: ReturnType<typeof useSectionJump>;
  planFiles: AllPlanFiles;
}) => {
  if (resolved?.kind === "pdf") {
    return <ChartPdf data={resolved.data} keyId={resolved.keyId} />;
  }
  if (chart.loading && stage.chosen === null) {
    return (
      <div className="p-3.5">
        <ChartSkeleton />
      </div>
    );
  }
  if (
    resolved?.kind === "text" &&
    stage.textMode !== null &&
    chart.arrangement !== null
  ) {
    return (
      <PageScrollArea contained>
        <div className="p-3.5 md:pb-0">
          <TextChart
            arrangement={chart.arrangement}
            item={item}
            song={song}
            instrument={instrument}
            mode={stage.textMode}
            textSize={textSize}
            jump={jump}
            reason={resolved.reason}
          />
        </div>
      </PageScrollArea>
    );
  }
  if (stage.shownFile !== null) {
    return (
      <StagePanel>
        <PlanFileViewer
          key={stage.shownFile.id}
          serviceTypeId={serviceTypeId}
          planId={planId}
          file={stage.shownFile}
        />
      </StagePanel>
    );
  }
  return (
    <div className="flex flex-1 flex-col p-3.5">
      {planFiles.loading ? (
        <ChartSkeleton />
      ) : (
        <NoChart
          item={item}
          failure={chart.failure ?? planFiles.failure}
          canAdd
        />
      )}
    </div>
  );
};

/**
 * The controls over the chart. On phones how it reads is behind one button, so the tools keep
 * to one row and the chart starts higher.
 */
const StageTools = ({
  item,
  arrangement,
  mode,
  onMode,
  song,
  onSong,
  prefs,
  updatePrefs,
  isText,
  click,
  files,
}: {
  item: PlanItem;
  arrangement: ChordChartArrangement | null;
  /** Null while a file is up instead of the chart. */
  mode: ChartMode | null;
  onMode: (mode: ChartMode) => void;
  song: SongPractice;
  onSong: (song: SongPractice) => void;
  prefs: ReturnType<typeof useSongPractice>["prefs"];
  updatePrefs: ReturnType<typeof useSongPractice>["updatePrefs"];
  /** Whether the chart is drawn as text, which can be sized. */
  isText: boolean;
  click: ClickControls | null;
  files: ReactNode;
}) => {
  // Numbers read the same with or without a capo.
  const capo: CapoControls | null =
    arrangement === null || mode !== "chords" || prefs.instrument !== undefined
      ? null
      : {
          sounding:
            parseKey(arrangement.chordChartKey) === null
              ? null
              : soundingKey(item, arrangement, song),
          capo: song.capo,
          onChoose: (fret) => {
            onSong({ ...song, capo: fret });
          },
        };
  const textSize = isText ? (
    <TextSizeControl
      size={prefs.textSize}
      onStep={(step) => {
        updatePrefs((current) => ({
          ...current,
          textSize: stepTextSize(current.textSize, step),
        }));
      }}
    />
  ) : null;
  return (
    <>
      {arrangement === null ? null : (
        <>
          <TabsList className="max-md:hidden">
            <TabsTrigger value="chords">Chords</TabsTrigger>
            <TabsTrigger value="numbers">Numbers</TabsTrigger>
            <TabsTrigger value="lyrics">Lyrics</TabsTrigger>
          </TabsList>
          <div className="md:hidden">
            <ChartLookSheet
              mode={mode}
              onMode={onMode}
              capo={capo}
              textSize={textSize}
            />
          </div>
        </>
      )}
      {arrangement === null || mode === null || mode === "lyrics" ? null : (
        <KeyControl
          item={item}
          arrangement={arrangement}
          song={song}
          onSong={onSong}
          instrument={prefs.instrument}
          onInstrument={(instrument) => {
            updatePrefs((current) => ({ ...current, instrument }));
          }}
        />
      )}
      {capo === null ? null : (
        <div className="max-md:hidden">
          <CapoMenu {...capo} />
        </div>
      )}
      <div className="ml-auto flex min-w-0 items-center gap-1">
        <PracticeClickButton controls={click} />
        {textSize === null ? null : (
          <div className="max-md:hidden">{textSize}</div>
        )}
        {files}
      </div>
    </>
  );
};

/**
 * One item on the stage: its title and the song's details, the controls for how the chart
 * reads, the chart (or a chart file, lead sheet, or video), notes, and the player for its
 * recordings. It remounts for each item, so choices made for one song start fresh on the next.
 */
export const PracticeStage = ({
  serviceTypeId,
  planId,
  item,
  planFiles,
  voices,
  lastTrack,
  onChooseTrack,
  click,
  navigation,
}: {
  serviceTypeId: string;
  planId: string;
  item: PlanItem;
  planFiles: AllPlanFiles;
  voices: PlanVoiceParts;
  /** The recording chosen on an earlier song, whose counterpart opens here. */
  lastTrack: PlanFile | undefined;
  onChooseTrack: (track: PlanFile) => void;
  click: ClickControls | null;
  /** Previous and next controls and the phone setlist button, beside the title. */
  navigation: ReactNode;
}) => {
  const { prefs, updatePrefs, song, setSong } = useSongPractice(item);
  const change = useSeenSong(serviceTypeId, planId, item);
  const chart = useArrangementChart(item);
  const itemFiles = useMemo(
    () => practiceFiles(planFiles.files, item, voices.ownPart),
    [planFiles.files, item, voices.ownPart]
  );
  const stage = useStageSource(
    { hasChart: chart.arrangement !== null, loading: chart.loading },
    prefs.mode,
    itemFiles
  );
  const jump = useSectionJump();
  const view =
    chart.arrangement === null || stage.textMode === null
      ? null
      : chartView({
          mode: stage.textMode,
          keys: chart.arrangement.keys,
          planKeyId: item.key?.id ?? null,
          chosenKey: song.key,
          capo: song.capo,
          instrument: prefs.instrument,
        });
  // The arrangement's own charts are the Chords and Lyrics tabs, so the menu lists the rest.
  const menuFiles =
    chart.arrangement === null
      ? itemFiles
      : {
          ...itemFiles,
          charts: itemFiles.charts.filter(
            (file) => !file.providerType.startsWith("AttachmentChart")
          ),
        };

  const resolved = useResolvedChart(view, chart.arrangement, item);
  const hasFiles = allFiles(menuFiles).length > 0;
  const showMode = (mode: ChartMode) => {
    stage.setChosen(mode);
    updatePrefs((current) => ({ ...current, mode }));
  };

  return (
    <Tabs
      value={stage.source ?? "none"}
      onValueChange={(value: string) => {
        if (isChartMode(value)) {
          showMode(value);
        }
      }}
      className="group/panes min-h-0 flex-1"
      data-to-edge={itemFiles.tracks.length === 0 || undefined}
    >
      <StageTitle item={item} change={change} navigation={navigation} />
      <ChartPane
        label="Chart"
        tools={
          chart.arrangement === null &&
          click === null &&
          !hasFiles ? undefined : (
            <StageTools
              item={item}
              arrangement={chart.arrangement}
              mode={stage.textMode}
              onMode={showMode}
              song={song}
              onSong={setSong}
              prefs={prefs}
              updatePrefs={updatePrefs}
              isText={resolved?.kind === "text"}
              click={click}
              files={
                <FilesMenu
                  files={menuFiles}
                  selected={stage.shownFile}
                  onChoose={(file) => {
                    stage.setChosen(fileSource(file));
                  }}
                />
              }
            />
          )
        }
      >
        <ItemNotes notes={item.description} />
        {resolved === null ? null : (
          <MissingSections
            item={item}
            arrangement={chart.arrangement}
            className="shrink-0 px-4 py-2"
          />
        )}
        <TabsContent
          value={stage.source ?? "none"}
          className="flex min-h-0 flex-1 flex-col"
        >
          <StageBody
            serviceTypeId={serviceTypeId}
            planId={planId}
            item={item}
            song={song}
            instrument={prefs.instrument}
            chart={chart}
            stage={stage}
            resolved={resolved}
            textSize={prefs.textSize}
            jump={jump}
            planFiles={planFiles}
          />
        </TabsContent>
      </ChartPane>
      {itemFiles.tracks.length > 0 ? (
        <div className="shrink-0 md:pb-4">
          <PracticePlayer
            serviceTypeId={serviceTypeId}
            planId={planId}
            songTitle={item.title}
            tracks={itemFiles.tracks}
            otherKeys={itemFiles.otherKeys}
            lastTrack={lastTrack}
            voiceParts={voices.voiceParts}
            onChooseTrack={onChooseTrack}
          />
        </div>
      ) : null}
    </Tabs>
  );
};
