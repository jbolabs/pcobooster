import type {
  ChordChartArrangement,
  ChordChartSong,
} from "@pcobooster/contracts/http/chord-charts";
import {
  CHORD_CHART_KEYS,
  parseKey,
  transposeKey,
} from "@pcobooster/planning-center-models/chord-chart-chords";
import { toggleChartTextStyle } from "@pcobooster/planning-center-models/chord-chart-style";
import type { ChartTextStyle } from "@pcobooster/planning-center-models/chord-chart-style";
import {
  chartActionLabel,
  keyContextLabel,
  keyEndingLabel,
  missingChartLabel,
  planningCenterArrangementUrl,
  planningCenterSongUrl,
} from "@pcobooster/planning-center-models/song-detail";
import type { SongPageSearch } from "@pcobooster/planning-center-models/song-detail";
import type { KeyOption } from "@pcobooster/planning-center-models/types";
import { useHotkey, useHotkeys } from "@tanstack/react-hotkeys";
import type { RegisterableHotkey } from "@tanstack/react-hotkeys";
import { useBlocker, useNavigate } from "@tanstack/react-router";
import {
  ArrowUpDown,
  Check,
  ChevronDown,
  CircleDot,
  Copy,
  Ellipsis,
  ExternalLink,
  Eye,
  FileInput,
  Pencil,
  Plus,
  Search,
  TriangleAlert,
  Undo2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent, ReactElement, ReactNode, RefObject } from "react";
import { toast } from "sonner";

import { HotkeyChord } from "@/components/hotkey-chord";
import { PageScrollArea, PageShell } from "@/components/page-shell";
import { ChartPane } from "@/components/songs/chart-pane";
import { ChordChartCreateDialog } from "@/components/songs/chord-chart-create-dialog";
import { highlightChordChart } from "@/components/songs/chord-chart-highlight";
import { ChordChartImportDialog } from "@/components/songs/chord-chart-import-dialog";
import { ChordChartLayoutPopover } from "@/components/songs/chord-chart-layout-popover";
import { chordChartPrintStyle } from "@/components/songs/chord-chart-print-style";
import {
  PlanningCenterPdfPages,
  usePlanningCenterPdf,
} from "@/components/songs/planning-center-pdf-preview";
import {
  ArrangementPicker,
  KeyTabs,
  useSongSelection,
} from "@/components/songs/song-arrangement-controls";
import { SongLoadError } from "@/components/songs/song-load-error";
import { SongRecordingPlayer } from "@/components/songs/song-recording-player";
import { ChordChartEditorPageSkeleton } from "@/components/songs/songs-skeletons";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DeleteConfirmationDialog } from "@/components/ui/delete-confirmation-dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { HighlightedTextarea } from "@/components/ui/highlighted-textarea";
import { HoverLabel } from "@/components/ui/hover-card";
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog";
import { Spinner } from "@/components/ui/spinner";
import { useCaretAfterEdit } from "@/hooks/use-caret-after-edit";
import type { CaretAfterEdit } from "@/hooks/use-caret-after-edit";
import {
  useChordChartEditAccess,
  useRetryChordChartAccess,
} from "@/hooks/use-chord-chart-access";
import { useChordChartSong } from "@/hooks/use-chord-chart-song";
import { useChordChartWorkspace } from "@/hooks/use-chord-chart-workspace";
import type { ChordChartWorkspace } from "@/hooks/use-chord-chart-workspace";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePageTitle } from "@/hooks/use-page-title";
import { latchChartMode } from "@/lib/chart-mode";
import type { ChartMode, ChartModeState } from "@/lib/chart-mode";
import { chartWraps } from "@/lib/chart-wraps";
import type { ChordChartEditAccess } from "@/lib/chord-chart-access";
import { readChordChartSession } from "@/lib/chord-chart-draft";
import type { ChordChartExitBlock } from "@/lib/chord-chart-session";
import { editTextarea } from "@/lib/edit-textarea";
import { insertLine } from "@/lib/insert-line";
import { topOpenLayer } from "@/lib/open-layer";
import { padToPoint, tabbedLineWidth } from "@/lib/pad-to-point";
import { rememberRecentSong } from "@/lib/recent-songs";

const SAVE_HOTKEY = "Mod+S";
const EDIT_HOTKEY = "E";
/** Planning Center's own bold and italic tags, toggled around the selection. */
const STYLE_HOTKEYS = [
  { style: "b", label: "Bold", binding: "Mod+B" },
  { style: "i", label: "Italic", binding: "Mod+I" },
] as const satisfies readonly {
  style: ChartTextStyle;
  label: string;
  binding: RegisterableHotkey;
}[];
const COPIED_LABEL_MS = 2000;
const KEYS_PER_MODE = 12;

const SECTION_SNIPPETS = [
  "VERSE 1",
  "PRE-CHORUS",
  "CHORUS",
  "BRIDGE",
  "TAG",
  "INSTRUMENTAL",
] as const;

const CODE_SNIPPETS = [
  { label: "Column break", text: "COLUMN_BREAK" },
  { label: "Page break", text: "PAGE_BREAK" },
  { label: "Page break (charts only)", text: "{{ PAGE_BREAK }}" },
  { label: "Note", text: "{ Note }" },
  { label: "Note (charts only)", text: "{{ Note }}" },
  { label: "Key change up a step", text: "TRANSPOSE KEY +2" },
] as const;

type SaveStatusLabel = "checking" | ChordChartWorkspace["status"];

/**
 * Each status as one word beside its icon, and in full on hover and for screen readers; phones
 * show the icon alone.
 */
const STATUS_LABELS: Record<SaveStatusLabel, { short: string; full: string }> =
  {
    checking: { short: "Checking…", full: "Checking Planning Center…" },
    saving: { short: "Saving…", full: "Saving…" },
    unsaved: { short: "Unsaved", full: "Unsaved changes" },
    failed: { short: "Not saved", full: "The last save didn’t go through" },
    keyless: { short: "Pick a key", full: "Pick the key to save" },
    saved: { short: "Saved", full: "Saved to Planning Center" },
  };

/** The chart's twelve keys in its own mode, for previewing and transposing. */
const keysInMode = (writtenKey: string | null): string[] => {
  const key = parseKey(writtenKey);
  if (key === null) {
    return CHORD_CHART_KEYS.slice(0, KEYS_PER_MODE);
  }
  return Array.from(
    { length: KEYS_PER_MODE },
    (_, step) => transposeKey(key, step).name
  );
};

/** Puts a heading or code on its own line at the caret, or above the selected lines. */
const insertAtCaret = (
  textarea: HTMLTextAreaElement | null,
  snippet: string
) => {
  if (textarea === null) {
    return;
  }
  const { selectionStart, selectionEnd, value } = textarea;
  const { at, insert } = insertLine(
    value,
    selectionStart,
    snippet,
    selectionEnd > selectionStart
  );
  editTextarea(textarea, { from: at, to: at, insert });
};

type FontStyle = Pick<
  CSSStyleDeclaration,
  "fontStyle" | "fontWeight" | "fontSize" | "fontFamily" | "tabSize"
>;

/** A computed CSS length, such as "24px", in pixels. */
const pixels = (length: string): number => Number(length.replace("px", ""));

let measureContext: CanvasRenderingContext2D | null = null;

/** Widths in the textarea's font: of a space, and of `text` with tabs at CSS tab stops. */
const measureInFont = (style: FontStyle, text: string) => {
  measureContext ??= document.createElement("canvas").getContext("2d");
  if (measureContext === null) {
    return { space: 0, text: 0 };
  }
  const context = measureContext;
  context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  context.fontKerning = "none";
  const space = context.measureText(" ").width;
  const width = tabbedLineWidth(
    text.split("\t").map((segment) => context.measureText(segment).width),
    space,
    Number(style.tabSize)
  );
  return { space, text: width };
};

/**
 * A double-click in the empty space past a line's end (or below the chart) pads it with
 * spaces and newlines so the caret lands where the click did, for placing chords freely.
 */
const padToDoubleClick = (event: MouseEvent<HTMLTextAreaElement>) => {
  const textarea = event.currentTarget;
  if (textarea.readOnly) {
    return;
  }
  const style = getComputedStyle(textarea);
  const rect = textarea.getBoundingClientRect();
  const x =
    event.clientX -
    rect.left -
    textarea.clientLeft -
    pixels(style.paddingLeft) +
    textarea.scrollLeft;
  const y =
    event.clientY -
    rect.top -
    textarea.clientTop -
    pixels(style.paddingTop) +
    textarea.scrollTop;
  const line = Math.max(0, Math.floor(y / pixels(style.lineHeight)));
  const lineText = textarea.value.split("\n")[line] ?? "";
  const width = measureInFont(style, lineText);
  if (width.space === 0) {
    return;
  }
  const edit = padToPoint(textarea.value, line, (x - width.text) / width.space);
  if (edit === null) {
    return;
  }
  editTextarea(textarea, { from: edit.at, to: edit.at, insert: edit.insert });
};

/** Toggles a style's tags around the textarea's selection. */
const toggleStyleAtSelection = (
  textarea: HTMLTextAreaElement | null,
  style: ChartTextStyle
) => {
  if (textarea === null || textarea.readOnly) {
    return;
  }
  const edit = toggleChartTextStyle(
    textarea.value,
    textarea.selectionStart,
    textarea.selectionEnd,
    style
  );
  editTextarea(textarea, edit);
  textarea.setSelectionRange(edit.selectionStart, edit.selectionEnd);
};

const scheduleReset = (reset: () => void): (() => void) => {
  const timeout = window.setTimeout(reset, COPIED_LABEL_MS);
  return () => {
    window.clearTimeout(timeout);
  };
};

const useCopyChart = (chart: string) => {
  const [copied, setCopied] = useState(false);
  useEffect(
    () =>
      copied
        ? scheduleReset(() => {
            setCopied(false);
          })
        : undefined,
    [copied]
  );
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(chart);
      setCopied(true);
    } catch {
      toast.error("Your browser blocked copying. Select the text and copy it.");
    }
  };
  return { copied, copy };
};

/** Copies the chart's text and says so; the browser may refuse. */
const copyChartText = async (chart: string) => {
  try {
    await navigator.clipboard.writeText(chart);
    toast(
      "Chart text copied. Paste it into Lyrics & Chords in Planning Center."
    );
  } catch {
    toast.error("Your browser blocked copying. Select the text and copy it.");
  }
};

/** Section headings and Planning Center codes to drop in at the caret. */
const InsertItems = ({
  textareaRef,
  onEdit,
}: {
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  onEdit: () => void;
}) => (
  <>
    <DropdownMenuGroup>
      <DropdownMenuLabel>Style</DropdownMenuLabel>
      {STYLE_HOTKEYS.map((item) => (
        <DropdownMenuItem
          key={item.style}
          onClick={() => {
            toggleStyleAtSelection(textareaRef.current, item.style);
            onEdit();
          }}
        >
          {item.label}
          <HotkeyChord
            id={`chord-chart-style-${item.style}`}
            binding={item.binding}
            className="ml-auto"
          />
        </DropdownMenuItem>
      ))}
    </DropdownMenuGroup>
    <DropdownMenuSeparator />
    <DropdownMenuGroup>
      <DropdownMenuLabel>Section</DropdownMenuLabel>
      {SECTION_SNIPPETS.map((section) => (
        <DropdownMenuItem
          key={section}
          onClick={() => {
            insertAtCaret(textareaRef.current, section);
            onEdit();
          }}
        >
          {section}
        </DropdownMenuItem>
      ))}
    </DropdownMenuGroup>
    <DropdownMenuSeparator />
    <DropdownMenuGroup>
      <DropdownMenuLabel>Planning Center codes</DropdownMenuLabel>
      {CODE_SNIPPETS.map((code) => (
        <DropdownMenuItem
          key={code.label}
          onClick={() => {
            insertAtCaret(textareaRef.current, code.text);
            onEdit();
          }}
        >
          {code.label}
        </DropdownMenuItem>
      ))}
    </DropdownMenuGroup>
  </>
);

/** Beside the preview on a tablet or small laptop, the tools fit one row without icons. */
const roomyIconClass = "@max-[29.5rem]/pane:hidden";

const InsertMenu = ({
  textareaRef,
  disabled,
}: {
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  disabled: boolean;
}) => {
  const caretAfterEdit = useCaretAfterEdit(textareaRef);
  return (
    <DropdownMenu onOpenChange={caretAfterEdit.handleOpenChange}>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="sm" disabled={disabled} />}
      >
        <Plus aria-hidden className={roomyIconClass} />
        Insert
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-56"
        finalFocus={caretAfterEdit.finalFocus}
      >
        <InsertItems
          textareaRef={textareaRef}
          onEdit={caretAfterEdit.handleEdit}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

/** The twelve keys in the chart's mode to rewrite its chords in. */
const TransposeItems = ({
  writtenKey,
  onTranspose,
}: {
  writtenKey: string | null;
  onTranspose: (key: string) => void;
}) => {
  const current = parseKey(writtenKey);
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>Rewrite chords in</DropdownMenuLabel>
      {keysInMode(writtenKey).map((key) => (
        <DropdownMenuItem
          key={key}
          onClick={() => {
            onTranspose(key);
          }}
        >
          <span>{key}</span>
          {key === current?.name ? (
            <Check className="ml-auto" aria-hidden />
          ) : null}
        </DropdownMenuItem>
      ))}
    </DropdownMenuGroup>
  );
};

const TransposeMenu = ({
  writtenKey,
  disabled,
  onTranspose,
}: {
  writtenKey: string | null;
  disabled: boolean;
  onTranspose: (key: string) => void;
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger
      render={
        <Button
          variant="ghost"
          size="sm"
          disabled={disabled || parseKey(writtenKey) === null}
          aria-label="Transpose chords"
        />
      }
    >
      <span>Transpose</span>
      <ChevronDown
        className={`text-muted-foreground ${roomyIconClass}`}
        aria-hidden
      />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" className="w-48">
      <TransposeItems writtenKey={writtenKey} onTranspose={onTranspose} />
    </DropdownMenuContent>
  </DropdownMenu>
);

/**
 * A key Planning Center holds that the list lacks (such as Gb) stays shown as written. Planning
 * Center saves no chart without a key, so a chart that has none asks for one and none can be
 * chosen.
 */
const WrittenKeySelect = ({
  value,
  disabled,
  onChange,
}: {
  value: string | null;
  disabled: boolean;
  onChange: (key: string) => void;
}) => (
  <NativeSelect
    aria-label="Key the chords are written in"
    className="@max-[29.5rem]/pane:w-36"
    size="sm"
    value={value ?? ""}
    disabled={disabled}
    onChange={(event) => {
      onChange(event.target.value);
    }}
  >
    {value === null ? (
      <NativeSelectOption value="" disabled>
        Pick a key
      </NativeSelectOption>
    ) : null}
    {value === null || CHORD_CHART_KEYS.includes(value) ? null : (
      <NativeSelectOption
        value={value}
      >{`Written in ${value}`}</NativeSelectOption>
    )}
    <NativeSelectOptGroup label="Major">
      {CHORD_CHART_KEYS.slice(0, KEYS_PER_MODE).map((key) => (
        <NativeSelectOption key={key} value={key}>
          {`Written in ${key}`}
        </NativeSelectOption>
      ))}
    </NativeSelectOptGroup>
    <NativeSelectOptGroup label="Minor">
      {CHORD_CHART_KEYS.slice(KEYS_PER_MODE).map((key) => (
        <NativeSelectOption key={key} value={key}>
          {`Written in ${key}`}
        </NativeSelectOption>
      ))}
    </NativeSelectOptGroup>
  </NativeSelect>
);

const statusIcon = (status: SaveStatusLabel) => {
  if (status === "saving" || status === "checking") {
    return <Spinner aria-hidden />;
  }
  if (status === "failed") {
    return <TriangleAlert className="text-destructive" aria-hidden />;
  }
  return status === "saved" ? (
    <Check aria-hidden />
  ) : (
    <CircleDot className="text-muted-foreground" aria-hidden />
  );
};

/**
 * Where the chart stands against Planning Center, and the Save as you type setting behind it.
 * Saving as you type keeps Planning Center's own PDF preview current while you write. On
 * phones it is an icon, its words in the label.
 */
const SaveStatusMenu = ({ workspace }: { workspace: ChordChartWorkspace }) => {
  const status: SaveStatusLabel = workspace.ready
    ? workspace.status
    : "checking";
  const label = STATUS_LABELS[status];
  return (
    <DropdownMenu>
      <span className="sr-only" aria-live="polite">
        {label.full}
      </span>
      <HoverLabel
        label={label.full}
        side="bottom"
        align="end"
        trigger={
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="sm"

                aria-label={`${label.full}. Save settings`}
              />
            }
          />
        }
      >
        {statusIcon(status)}
        <span className="text-muted-foreground max-md:hidden">
          {label.short}
        </span>
        <ChevronDown
          className="text-muted-foreground max-md:hidden"
          aria-hidden
        />
      </HoverLabel>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuCheckboxItem
          checked={workspace.saveAsYouType}
          onCheckedChange={(checked) => {
            workspace.handleSaveAsYouTypeChange(checked);
          }}
        >
          Save as you type
        </DropdownMenuCheckboxItem>
        <p className="text-muted-foreground px-3 pb-2 text-xs">
          Saves to Planning Center a moment after you stop typing, so its
          preview keeps up. Turn it off to save only when you choose.
        </p>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={!workspace.canSave}
          onClick={workspace.handleSave}
        >
          Save now
          <HotkeyChord
            id="save-chord-chart"
            binding={SAVE_HOTKEY}
            className="ml-auto"
          />
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

/**
 * Someone saved a newer version in Planning Center while this editor had unsaved edits.
 * Saving waits until the person keeps one, and keeping theirs over yours asks first.
 */
const ConflictNotice = ({ workspace }: { workspace: ChordChartWorkspace }) => {
  const [confirming, setConfirming] = useState(false);
  // Taking theirs discards this editor's text, so it can be copied out first.
  const { copied, copy } = useCopyChart(workspace.draft.chart);
  const theirsLoaded = (workspace.conflict?.theirs ?? null) !== null;
  return (
    <>
      <Alert className="shrink-0">
        <TriangleAlert aria-hidden />
        <AlertTitle>Someone changed this chart in Planning Center</AlertTitle>
        <AlertDescription>
          <p>
            Saving is paused so neither version is lost. Keep theirs, or replace
            it with yours. Copy yours first to keep it either way.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              size="sm"

              onClick={() => {
                void copy();
              }}
            >
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
              {copied ? "Copied" : "Copy mine"}
            </Button>
            <Button
              variant="outline"
              size="sm"

              disabled={!theirsLoaded}
              onClick={workspace.handleUseTheirs}
            >
              Use the Planning Center version
            </Button>
            <Button
              size="sm"

              disabled={!theirsLoaded}
              onClick={() => {
                setConfirming(true);
              }}
            >
              Keep mine
            </Button>
            {theirsLoaded ? null : (
              <Button
                variant="ghost"
                size="sm"

                onClick={workspace.handleRetryTheirs}
              >
                Load their version
              </Button>
            )}
          </div>
        </AlertDescription>
      </Alert>
      <DeleteConfirmationDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Replace their version with yours?"
        description="Saves your chart to Planning Center as it is now. The changes they saved are lost."
        confirmLabel="Keep mine"
        onConfirm={() => {
          setConfirming(false);
          workspace.handleKeepMine();
        }}
      />
    </>
  );
};

const SaveControls = ({ workspace }: { workspace: ChordChartWorkspace }) => (
  <>
    <SaveStatusMenu workspace={workspace} />
    {workspace.needsSave ? (
      <Button size="sm" onClick={workspace.handleSave}>
        {workspace.status === "failed" ? "Try again" : "Save"}
      </Button>
    ) : null}
  </>
);

/**
 * Copying the chart's text, Planning Center, and (while editing) the edits that act on the
 * whole arrangement.
 */
const ChartMoreMenu = ({
  song,
  arrangement,
  chart,
  caretAfterEdit,
  children,
}: {
  song: ChordChartSong;
  arrangement: ChordChartArrangement;
  /** The chart text to copy: the draft while editing, else the saved chart. */
  chart: string;
  /** Edit mode's, so an item that edits the text leaves the caret there. */
  caretAfterEdit?: CaretAfterEdit;
  /** Edit mode's items, listed before Copy chart text. */
  children?: ReactNode;
}) => (
  <DropdownMenu onOpenChange={caretAfterEdit?.handleOpenChange}>
    <HoverLabel
      label="More actions"
      side="bottom"
      trigger={
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"

              aria-label="More actions"
            />
          }
        />
      }
    >
      <Ellipsis aria-hidden />
    </HoverLabel>
    <DropdownMenuContent
      align="end"
      className="w-64"
      finalFocus={caretAfterEdit?.finalFocus}
    >
      {children}
      <DropdownMenuItem
        disabled={chart.trim() === ""}
        onClick={() => {
          void copyChartText(chart);
        }}
      >
        <Copy aria-hidden />
        Copy chart text
      </DropdownMenuItem>
      <DropdownMenuItem
        onClick={() => {
          window.open(
            planningCenterArrangementUrl(song.id, arrangement.id),
            "_blank",
            "noopener,noreferrer"
          );
        }}
      >
        <ExternalLink aria-hidden />
        Open in Planning Center
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);

/**
 * The row above the chart, the same reading and editing: which chart shows on the left, what
 * to do with it on the right.
 */
const ChartToolbar = ({
  children,
  actions,
}: {
  children: ReactNode;
  actions: ReactNode;
}) => (
  <div className="flex min-w-0 shrink-0 items-center gap-2">
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
      {children}
    </div>
    <div className="flex shrink-0 items-center gap-1">{actions}</div>
  </div>
);

/** Edit and Done on phones: one full-width action at the bottom of the screen. */
const PhoneBottomAction = ({ children }: { children: ReactNode }) => (
  <div className="bg-background pb-safe-3 sticky bottom-0 z-10 pt-2 md:hidden">
    {children}
  </div>
);

/** Focuses the first of `elements` on screen (phones and desktops show different ones). */
const focusVisible = (elements: readonly (HTMLElement | null)[]) => {
  elements
    .find((element) => element !== null && element.offsetParent !== null)
    ?.focus();
};

interface ChartViewProps {
  song: ChordChartSong;
  arrangement: ChordChartArrangement;
  /** Active first, then archived. */
  arrangements: readonly ChordChartArrangement[];
  /** The key whose chart shows; null for the lyrics sheet. */
  chartKey: KeyOption | null;
  onShow: (search: SongPageSearch) => void;
  /** The person switched modes, so focus moves to where they will work. */
  takeFocus: boolean;
}

/**
 * The chosen key in words, on touch too: "G" or "G → A" with one key (no tabs show), and
 * "Ends in A" beside the tabs when the chosen key changes.
 */
const KeyContext = ({
  arrangement,
  chartKey,
}: {
  arrangement: ChordChartArrangement;
  chartKey: KeyOption | null;
}) => {
  if (chartKey === null) {
    return null;
  }
  const label =
    arrangement.keys.length > 1
      ? keyEndingLabel(chartKey)
      : keyContextLabel(chartKey);
  return label === null ? null : (
    <p className="text-muted-foreground shrink-0 text-sm tabular-nums">
      {label}
    </p>
  );
};

/** Why editing isn't offered: the permissions read failed, with a way to try again. */
const AccessUnavailable = () => {
  const retry = useRetryChordChartAccess();
  return (
    <p className="text-muted-foreground flex shrink-0 items-center gap-2 text-xs">
      Couldn’t check whether you can edit this chart.
      <Button variant="link" size="xs" onClick={retry}>
        Try again
      </Button>
    </p>
  );
};

const ChartRecordings = ({
  song,
  arrangement,
  chartKey,
  children,
}: Pick<ChartViewProps, "song" | "arrangement" | "chartKey"> & {
  children: (video: ReactNode, controls: ReactNode) => ReactElement;
}) => (
  <SongRecordingPlayer
    songId={song.id}
    arrangementId={arrangement.id}
    keyId={chartKey?.id ?? null}
    songTitle={song.title}
  >
    {children}
  </SongRecordingPlayer>
);

/**
 * The chart as Planning Center saved it: its own PDF for the chosen key (the lyrics sheet
 * without one), full width. People who can edit get an Edit button (and E); nobody else sees
 * editing at all.
 */
const ChartReader = ({
  song,
  arrangement,
  arrangements,
  chartKey,
  onShow,
  takeFocus,
  onEdit,
  accessUnavailable,
}: ChartViewProps & {
  onEdit: (() => void) | null;
  accessUnavailable: boolean;
}) => {
  const { pagesRef, pdf } = usePlanningCenterPdf({
    songId: song.id,
    arrangement,
    keyId: chartKey?.id ?? null,
  });
  // Edits that never reached Planning Center aren't in the chart below; Edit brings them back.
  const hasDraft =
    onEdit !== null &&
    (readChordChartSession(arrangement.id)?.draft ?? null) !== null;
  const editRef = useRef<HTMLButtonElement>(null);
  const phoneEditRef = useRef<HTMLButtonElement>(null);
  const focusOnOpen = useRef(takeFocus);
  useEffect(() => {
    if (focusOnOpen.current) {
      focusVisible([editRef.current, phoneEditRef.current]);
    }
  }, []);
  return (
    <PageShell layout="fill">
      <h1 className="sr-only">{`${song.title}, ${chartActionLabel(chartKey).toLowerCase()}`}</h1>
      <ChartToolbar
        actions={
          <>
            {hasDraft ? (
              <p className="text-muted-foreground px-1 text-sm">
                Unsaved draft
              </p>
            ) : null}
            {onEdit === null ? null : (
              <Button
                ref={editRef}
                variant="outline"
                size="sm"
                className="max-md:hidden"
                onClick={onEdit}
              >
                <Pencil aria-hidden />
                Edit
                <HotkeyChord id="edit-chord-chart" binding={EDIT_HOTKEY} />
              </Button>
            )}
            <ChartMoreMenu
              song={song}
              arrangement={arrangement}
              chart={arrangement.chordChart}
            />
          </>
        }
      >
        <ArrangementPicker
          arrangements={arrangements}
          arrangement={arrangement}
          onShow={onShow}
        />
        <KeyTabs
          arrangement={arrangement}
          keyId={chartKey?.id ?? null}
          onShow={onShow}
        />
        <KeyContext arrangement={arrangement} chartKey={chartKey} />
        {pdf.rendering ? (
          <Spinner aria-label="Rendering in Planning Center" />
        ) : null}
      </ChartToolbar>
      {accessUnavailable ? <AccessUnavailable /> : null}
      <ChartRecordings
        song={song}
        arrangement={arrangement}
        chartKey={chartKey}
      >
        {(video, controls) => (
          <>
            <div className="flex min-h-0 flex-1 flex-col gap-3 md:flex-row">
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <PageScrollArea contained>
                  <div className="flex flex-col items-center max-md:pb-4">
                    <div className="flex w-full max-w-[52rem] flex-col">
                      <PlanningCenterPdfPages
                        pdf={pdf}
                        pagesRef={pagesRef}
                        missingLabel={missingChartLabel(chartKey)}
                        fallbackHref={planningCenterArrangementUrl(
                          song.id,
                          arrangement.id
                        )}
                      />
                    </div>
                  </div>
                </PageScrollArea>
              </div>
              {video === null ? null : (
                <aside className="shrink-0 md:w-80 xl:w-96">{video}</aside>
              )}
            </div>
            {controls}
          </>
        )}
      </ChartRecordings>
      {onEdit === null ? null : (
        <>
          {/* A short chart still puts the phone's Edit at the bottom of the screen. */}
          <div className="flex-1 md:hidden" />
          <PhoneBottomAction>
            <Button
              ref={phoneEditRef}
              size="lg"

              className="w-full"
              onClick={onEdit}
            >
              <Pencil aria-hidden />
              Edit
            </Button>
          </PhoneBottomAction>
        </>
      )}
    </PageShell>
  );
};

/** The chart's text under the tools that write it: its key, Transpose, Insert, and Import. */
const EditorPane = ({
  workspace,
  arrangement,
  textareaRef,
  onImport,
}: {
  workspace: ChordChartWorkspace;
  arrangement: ChordChartArrangement;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  onImport: () => void;
}) => {
  const { draft } = workspace;
  const { fontClassName, chordClassName } = chordChartPrintStyle(
    draft.layout,
    arrangement.layout
  );
  const highlighted = useMemo(
    () => highlightChordChart(draft.chart, chordClassName),
    [draft.chart, chordClassName]
  );
  const editable = workspace.ready && !workspace.committing;
  const empty = draft.chart.trim() === "";
  const isMobile = useIsMobile();
  const wraps = isMobile && chartWraps(draft.chart);
  return (
    <ChartPane
      label="Chart text"
      tools={
        <>
          <WrittenKeySelect
            value={draft.key}
            disabled={!editable}
            onChange={workspace.handleKeyChange}
          />
          {/* Phones keep these in the ⋯ menu; wider panes wrap them one by one. */}
          <div className="contents max-md:hidden">
            <TransposeMenu
              writtenKey={draft.key}
              disabled={!editable}
              onTranspose={workspace.handleTranspose}
            />
            <InsertMenu textareaRef={textareaRef} disabled={!editable} />
            <Button
              variant={empty ? "secondary" : "ghost"}
              size="sm"
              disabled={!editable}
              aria-label={empty ? "Find lyrics" : "Import lyrics or chords"}
              onClick={onImport}
            >
              {empty ? (
                <Search aria-hidden />
              ) : (
                <FileInput aria-hidden className={roomyIconClass} />
              )}
              {empty ? "Find lyrics" : "Import"}
            </Button>
          </div>
        </>
      }
    >
      <div className={`flex min-h-0 flex-1 flex-col ${fontClassName}`}>
        <HighlightedTextarea
          ref={textareaRef}
          aria-label="Lyrics and chords"
          className="min-h-80 flex-1"
          placeholder={
            "VERSE 1\n[G]Type lyrics with [C]chords in brackets\n\nCHORUS\n..."
          }
          readOnly={!editable}
          value={draft.chart}
          highlight={highlighted}
          wraps={wraps}
          onDoubleClick={wraps ? undefined : padToDoubleClick}
          onChange={(event) => {
            workspace.handleChartChange(event.target.value);
          }}
        />
      </div>
    </ChartPane>
  );
};

/** Why the preview may trail the editor, with a way to catch it up. */
const PreviewStatus = ({ workspace }: { workspace: ChordChartWorkspace }) => {
  if (workspace.conflict !== null) {
    return (
      <p className="text-muted-foreground min-w-0 truncate text-xs">
        Planning Center’s version
      </p>
    );
  }
  if (!workspace.needsSave) {
    return null;
  }
  return (
    <Button variant="outline" size="xs" onClick={workspace.handleSave}>
      Save to update
    </Button>
  );
};

/**
 * Planning Center's PDF of the last save beside the editor, under the tools that change how
 * it prints: the key it shows and its formatting.
 */
const PreviewPane = ({
  song,
  arrangement,
  chartKey,
  onShow,
  workspace,
}: Pick<ChartViewProps, "song" | "arrangement" | "chartKey" | "onShow"> & {
  workspace: ChordChartWorkspace;
}) => {
  const { pagesRef, pdf } = usePlanningCenterPdf({
    songId: song.id,
    arrangement,
    keyId: chartKey?.id ?? null,
  });
  return (
    <ChartPane
      label="Preview"
      tools={
        <>
          {arrangement.keys.length > 1 ? (
            <KeyTabs
              arrangement={arrangement}
              keyId={chartKey?.id ?? null}
              onShow={onShow}
            />
          ) : (
            <p className="text-muted-foreground min-w-0 truncate px-1.5 text-sm">
              {chartKey === null ? "Lyrics sheet" : chartActionLabel(chartKey)}
            </p>
          )}
          {pdf.rendering ? (
            <Spinner aria-label="Rendering in Planning Center" />
          ) : null}
          <PreviewStatus workspace={workspace} />
          <div className="ml-auto flex shrink-0 items-center">
            <ChordChartLayoutPopover
              layout={workspace.draft.layout}
              disabled={!workspace.ready || workspace.committing}
              onChange={workspace.handleLayoutChange}
            />
          </div>
        </>
      }
    >
      <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
        <PlanningCenterPdfPages
          pdf={pdf}
          pagesRef={pagesRef}
          missingLabel={missingChartLabel(chartKey)}
          fallbackHref={planningCenterArrangementUrl(song.id, arrangement.id)}
        />
      </div>
    </ChartPane>
  );
};

type WorkspaceDialog = "import" | "copy" | "revert";

/** Why edits can't all be saved before leaving, in the person's words. */
const EXIT_BLOCK_REASONS: Record<ChordChartExitBlock, string> = {
  conflict:
    "Someone changed this chart in Planning Center. Keep one version before leaving.",
  failed:
    "The last save didn’t reach Planning Center. Save again, or revert your changes.",
  key: "Pick the key the chords are written in so your changes can save.",
  manual: "Save your changes first, or turn on Save as you type.",
};

/** Runs `run` after `delayMs`; returns the cancel. */
const afterDelay = (run: () => void, delayMs: number): (() => void) => {
  const timeout = window.setTimeout(run, delayMs);
  return () => {
    window.clearTimeout(timeout);
  };
};

/** How long a save may take before leaving without it is offered. */
const SAVE_STALL_MS = 8000;

/** True once `active` has stayed true for `delayMs`, so a stalled save can be stepped past. */
const useStalled = (active: boolean, delayMs: number): boolean => {
  const [stalled, setStalled] = useState(false);
  const [wasActive, setWasActive] = useState(active);
  if (wasActive !== active) {
    setWasActive(active);
    setStalled(false);
  }
  useEffect(
    () =>
      active
        ? afterDelay(() => {
            setStalled(true);
          }, delayMs)
        : undefined,
    [active, delayMs]
  );
  return active && stalled;
};

/**
 * The question a blocked navigation asks. Stay is always open; Save and leave waits for every
 * edit to land. When edits can't save, or a save stalls, the person may leave without them
 * (they stay in this browser's storage).
 */
const LeaveDialog = ({
  workspace,
  onStay,
  onLeave,
}: {
  workspace: ChordChartWorkspace;
  onStay: () => void;
  onLeave: () => void;
}) => {
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const stalled = useStalled(workspace.committing, SAVE_STALL_MS);
  const { exit } = workspace;
  const reason =
    problem ??
    (exit.kind === "blocked" ? EXIT_BLOCK_REASONS[exit.reason] : null);
  const offerLeave = reason !== null || stalled;
  const stay = () => {
    workspace.handleCancelExit();
    onStay();
  };
  // Drops a Done still waiting on a stalled save, so its late callback can't close the next editor.
  const leave = () => {
    workspace.handleCancelExit();
    onLeave();
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(open) => {
        if (!open) {
          stay();
        }
      }}
    >
      <ResponsiveDialogContent className="sm:max-w-md" showCloseButton={false}>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>
            {reason === null ? "Save before leaving?" : "Leave without saving?"}
          </ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            {reason ??
              (stalled
                ? "Planning Center hasn’t answered yet. Your changes stay in this browser if you leave."
                : "Your latest changes haven’t reached Planning Center yet.")}
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <ResponsiveDialogFooter>
          <Button type="button" variant="outline" onClick={stay}>
            Stay
          </Button>
          {offerLeave ? (
            <Button
              type="button"
              variant="destructive"

              onClick={leave}
            >
              Leave without saving
            </Button>
          ) : null}
          {reason === null ? (
            <Button
              type="button"

              disabled={saving}
              onClick={() => {
                setSaving(true);
                // Takes over a Done already waiting, so the navigation goes on once saved.
                workspace.handleExit({
                  onSaved: onLeave,
                  onBlocked: (blocked) => {
                    setSaving(false);
                    setProblem(EXIT_BLOCK_REASONS[blocked]);
                  },
                });
              }}
            >
              {saving ? "Saving…" : "Save and leave"}
            </Button>
          ) : null}
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};

/**
 * Asks before any navigation would leave edits unsaved: Back, the breadcrumb, a link, or
 * another arrangement. Closing the tab asks too. If the editor goes away while a navigation
 * waits (Done's save landed), the navigation goes on, since the person asked to leave.
 */
const LeaveGuard = ({
  workspace,
  arrangementId,
  allowNavigation,
}: {
  workspace: ChordChartWorkspace;
  arrangementId: string;
  /** Set right before a navigation the editor starts itself, such as after a copy. */
  allowNavigation: RefObject<boolean>;
}) => {
  const unsaved = workspace.exit.kind !== "leave";
  const blocker = useBlocker({
    shouldBlockFn: ({ action, current, next }) => {
      if (allowNavigation.current || !unsaved) {
        return false;
      }
      // Back closes an open dialog first (`BackClosesLayer`), which leaves nothing.
      if (action === "BACK" && topOpenLayer() !== undefined) {
        return false;
      }
      // Staying on this arrangement (another preview key, or filling in the URL) stays in
      // the editor.
      const nextArrangement =
        "arrangement" in next.search ? next.search.arrangement : undefined;
      return !(
        current.pathname === next.pathname && nextArrangement === arrangementId
      );
    },
    enableBeforeUnload: () => unsaved,
    withResolver: true,
  });
  const pendingProceed = useRef<(() => void) | null>(null);
  useEffect(() => {
    pendingProceed.current =
      blocker.status === "blocked" ? blocker.proceed : null;
  });
  useEffect(
    () => () => {
      pendingProceed.current?.();
    },
    []
  );
  if (blocker.status !== "blocked") {
    return null;
  }
  const { reset, proceed } = blocker;
  const handleStay = () => {
    reset();
  };
  const handleLeave = () => {
    proceed();
  };
  return (
    <LeaveDialog
      workspace={workspace}
      onStay={handleStay}
      onLeave={handleLeave}
    />
  );
};

/** Done, Saving… while it waits for the last save, then Keep editing if that save stalls. */
const doneButtonLabel = (committing: boolean, stalled: boolean): string => {
  if (stalled) {
    return "Keep editing";
  }
  return committing ? "Saving…" : "Done";
};

/** Phones keep one toolbar row: the less frequent tools live in the ⋯ menu. */
const PhoneEditorTools = ({
  workspace,
  textareaRef,
  caretAfterEdit,
  empty,
  onImport,
  onPreview,
}: {
  workspace: ChordChartWorkspace;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  caretAfterEdit: CaretAfterEdit;
  empty: boolean;
  onImport: () => void;
  onPreview: () => void;
}) => {
  const editable = workspace.ready && !workspace.committing;
  return (
    <DropdownMenuGroup>
      <DropdownMenuItem onClick={onPreview}>
        <Eye aria-hidden />
        Preview
      </DropdownMenuItem>
      <DropdownMenuItem disabled={!editable} onClick={onImport}>
        {empty ? <Search aria-hidden /> : <FileInput aria-hidden />}
        {empty ? "Find lyrics" : "Import lyrics or chords"}
      </DropdownMenuItem>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger
          disabled={!editable || parseKey(workspace.draft.key) === null}
        >
          <ArrowUpDown aria-hidden />
          Transpose
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="w-48">
          <TransposeItems
            writtenKey={workspace.draft.key}
            onTranspose={workspace.handleTranspose}
          />
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger disabled={!editable}>
          <Plus aria-hidden />
          Insert
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent
          className="w-56"
          finalFocus={caretAfterEdit.finalFocus}
        >
          <InsertItems
            textareaRef={textareaRef}
            onEdit={caretAfterEdit.handleEdit}
          />
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    </DropdownMenuGroup>
  );
};

/**
 * Editing the chart: the text beside Planning Center's preview (a sheet on phones), saved as
 * you type. Done saves every edit (including ones typed while a save was out), then goes back
 * to reading; leaving any other way asks first.
 */
const ChartEditor = ({
  song,
  arrangement,
  arrangements,
  chartKey,
  onShow,
  takeFocus,
  onDone,
}: ChartViewProps & { onDone: () => void }) => {
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<WorkspaceDialog | null>(null);
  const workspace = useChordChartWorkspace({
    songId: song.id,
    arrangement,
    // Copying sends the chart as it is now; saving the original meanwhile would surprise.
    held: dialog === "copy",
  });
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const allowNavigation = useRef(false);
  const isMobile = useIsMobile();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [blocked, setBlocked] = useState<string | null>(null);
  const dialogOpenChange = (name: WorkspaceDialog) => (open: boolean) => {
    setDialog(open ? name : null);
  };
  const editable = workspace.ready && !workspace.committing;
  const empty = workspace.draft.chart.trim() === "";

  useHotkey(SAVE_HOTKEY, workspace.handleSave, {
    ignoreInputs: false,
    preventDefault: true,
  });
  useHotkeys(
    STYLE_HOTKEYS.map((item) => ({
      hotkey: item.binding,
      callback: () => {
        toggleStyleAtSelection(textareaRef.current, item.style);
      },
    })),
    { target: textareaRef, ignoreInputs: false, preventDefault: true }
  );

  const focusOnOpen = useRef(takeFocus);
  useEffect(() => {
    if (focusOnOpen.current) {
      textareaRef.current?.focus();
    }
  }, []);

  const caretAfterEdit = useCaretAfterEdit(textareaRef);
  const handleDone = () => {
    setBlocked(null);
    workspace.handleExit({
      onSaved: onDone,
      onBlocked: (reason) => {
        setBlocked(EXIT_BLOCK_REASONS[reason]);
      },
    });
  };

  const preview = (
    <PreviewPane
      song={song}
      arrangement={arrangement}
      chartKey={chartKey}
      onShow={onShow}
      workspace={workspace}
    />
  );
  // A save that stalls can be stepped past: Done becomes Keep editing.
  const stalled = useStalled(workspace.committing, SAVE_STALL_MS);
  const doneLabel = doneButtonLabel(workspace.committing, stalled);
  const handleDoneTap = stalled ? workspace.handleCancelExit : handleDone;
  const openImport = () => {
    setDialog("import");
  };

  return (
    <PageShell layout="fill">
      <h1 className="sr-only">{`Editing ${song.title}`}</h1>
      <ChartToolbar
        actions={
          <>
            <SaveControls workspace={workspace} />
            <ChartMoreMenu
              song={song}
              arrangement={arrangement}
              chart={workspace.draft.chart}
              caretAfterEdit={caretAfterEdit}
            >
              {isMobile ? (
                <>
                  <PhoneEditorTools
                    workspace={workspace}
                    textareaRef={textareaRef}
                    caretAfterEdit={caretAfterEdit}
                    empty={empty}
                    onImport={openImport}
                    onPreview={() => {
                      setPreviewOpen(true);
                    }}
                  />
                  <DropdownMenuSeparator />
                </>
              ) : null}
              <DropdownMenuItem
                disabled={!editable}
                onClick={() => {
                  setDialog("copy");
                }}
              >
                <Plus aria-hidden />
                Copy to new arrangement…
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!editable || !workspace.revertable}
                onClick={() => {
                  setDialog("revert");
                }}
              >
                <Undo2 aria-hidden />
                Revert all changes…
              </DropdownMenuItem>
            </ChartMoreMenu>
            <Button
              variant="outline"
              size="sm"
              className="max-md:hidden"
              disabled={workspace.committing && !stalled}
              onClick={handleDoneTap}
            >
              {doneLabel}
            </Button>
          </>
        }
      >
        <ArrangementPicker
          arrangements={arrangements}
          arrangement={arrangement}
          onShow={onShow}
        />
      </ChartToolbar>
      {blocked === null ? null : (
        <output className="text-muted-foreground flex shrink-0 items-center gap-1.5 text-xs">
          <TriangleAlert className="size-3.5" aria-hidden />
          {blocked}
        </output>
      )}
      {workspace.restored ? (
        <p className="text-muted-foreground flex shrink-0 items-center gap-1 text-xs">
          Unsaved draft restored from this browser.
          <Button
            variant="link"
            size="xs"

            onClick={workspace.handleDiscard}
          >
            Discard
          </Button>
        </p>
      ) : null}
      {workspace.conflict === null ? null : (
        <ConflictNotice workspace={workspace} />
      )}
      <ChartRecordings
        song={song}
        arrangement={arrangement}
        chartKey={chartKey}
      >
        {(video, controls) => (
          <>
            <div
              className="group/panes flex min-h-0 flex-1 flex-col gap-3 md:grid md:grid-cols-1 md:grid-rows-2 lg:grid-cols-2 lg:grid-rows-1"
              data-to-edge={controls === null || undefined}
            >
              <EditorPane
                workspace={workspace}
                arrangement={arrangement}
                textareaRef={textareaRef}
                onImport={openImport}
              />
              {isMobile ? (
                video
              ) : (
                <div className="flex min-h-0 min-w-0 flex-col gap-3">
                  {video}
                  {preview}
                </div>
              )}
            </div>
            {controls}
          </>
        )}
      </ChartRecordings>
      <PhoneBottomAction>
        <Button
          size="lg"
          variant="outline"

          className="w-full"
          disabled={workspace.committing && !stalled}
          onClick={handleDoneTap}
        >
          {doneLabel}
        </Button>
      </PhoneBottomAction>
      <LeaveGuard
        workspace={workspace}
        arrangementId={arrangement.id}
        allowNavigation={allowNavigation}
      />
      {/* The PDF loads only while the sheet is open, so typing on a phone costs no renders. */}
      <Drawer
        open={isMobile && previewOpen}
        onOpenChange={setPreviewOpen}
        showSwipeHandle
      >
        <DrawerContent className="h-[calc(100dvh-3rem)]">
          <DrawerHeader>
            <DrawerTitle>Planning Center preview</DrawerTitle>
            <DrawerDescription className="sr-only">
              The chord chart as Planning Center renders it.
            </DrawerDescription>
          </DrawerHeader>
          <div className="flex min-h-0 flex-1 flex-col px-2 pt-4 pb-2">
            {preview}
          </div>
        </DrawerContent>
      </Drawer>
      <ChordChartImportDialog
        open={dialog === "import"}
        onOpenChange={dialogOpenChange("import")}
        song={song}
        arrangements={arrangements}
        onImport={(text, mode) => {
          workspace.handleImport(text, mode);
          if (mode === "append") {
            requestAnimationFrame(() => {
              const textarea = textareaRef.current;
              textarea?.scrollTo({ top: textarea.scrollHeight });
            });
          }
        }}
      />
      <ChordChartCreateDialog
        open={dialog === "copy"}
        onOpenChange={dialogOpenChange("copy")}
        songId={song.id}
        content={workspace.copy}
        copyOf={{
          name: arrangement.name,
          savedChanges: workspace.savedChanges,
          unsavedChanges: workspace.unsavedChanges,
        }}
        onCreated={(created) => {
          workspace.handleCopied();
          // The copy carries the edits, so moving to it leaves nothing behind.
          allowNavigation.current = true;
          void navigate({
            to: "/songs/$songId/chart",
            params: { songId: song.id },
            search: { arrangement: created.id },
          });
        }}
      />
      <DeleteConfirmationDialog
        open={dialog === "revert"}
        onOpenChange={dialogOpenChange("revert")}
        title="Revert all changes?"
        description={
          workspace.saveAsYouType
            ? "Puts back the chart, key, and formatting as they were before your changes, and saves that to Planning Center."
            : "Puts back the chart, key, and formatting as they were before your changes. Save to update Planning Center."
        }
        confirmLabel="Revert"
        onConfirm={() => {
          setDialog(null);
          workspace.handleRevert();
        }}
      />
    </PageShell>
  );
};

/**
 * A song without arrangements: editors can create one to write in; everyone else gets one
 * line and Planning Center.
 */
const NoArrangements = ({
  song,
  canCreate,
}: {
  song: ChordChartSong;
  canCreate: boolean;
}) => {
  const navigate = useNavigate();
  const [createOpen, setCreateOpen] = useState(false);
  if (!canCreate) {
    return (
      <PageShell>
        <h1 className="sr-only">{song.title}</h1>
        <p className="text-muted-foreground text-sm">
          No arrangements yet ·{" "}
          <a
            href={planningCenterSongUrl(song.id)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
          >
            Open in Planning Center
            <ExternalLink className="size-3" aria-hidden />
          </a>
        </p>
      </PageShell>
    );
  }
  return (
    <PageShell layout="center">
      <Empty>
        <EmptyHeader>
          <EmptyTitle>
            <h1>{song.title} has no arrangements</h1>
          </EmptyTitle>
          <EmptyDescription>
            Chord charts belong to an arrangement. Create one to start writing.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button
            onClick={() => {
              setCreateOpen(true);
            }}
          >
            Create arrangement
          </Button>
        </EmptyContent>
      </Empty>
      <ChordChartCreateDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        songId={song.id}
        copyOf={null}
        onCreated={(created) => {
          void navigate({
            to: "/songs/$songId/chart",
            params: { songId: song.id },
            search: { arrangement: created.id },
          });
        }}
      />
    </PageShell>
  );
};

/** Whether a key press belongs to an open menu or another control, not the page. */
const isInsideControl = (target: EventTarget | null): boolean =>
  target instanceof Element &&
  target.closest('[role="menu"], [role="listbox"], [role="dialog"]') !== null;

/**
 * The chart's mode: decided once per arrangement (see `latchChartMode`), then whatever the
 * person chooses with Edit, E, or Done.
 */
const useChartMode = (
  arrangement: ChordChartArrangement | null,
  access: ChordChartEditAccess
) => {
  const canEdit = access === "editor";
  const [modeState, setModeState] = useState<ChartModeState | null>(null);
  const latched = latchChartMode(modeState, arrangement, access);
  if (latched !== modeState) {
    setModeState(latched);
  }
  const current =
    modeState !== null && modeState.arrangementId === arrangement?.id
      ? modeState
      : null;
  const mode: ChartMode = canEdit && current?.mode === "edit" ? "edit" : "read";
  const choose = (next: ChartMode) => {
    if (arrangement !== null) {
      setModeState({ arrangementId: arrangement.id, mode: next, chosen: true });
    }
  };

  useHotkey(
    EDIT_HOTKEY,
    (event) => {
      if (!isInsideControl(event.target)) {
        choose("edit");
      }
    },
    {
      enabled: canEdit && arrangement !== null && mode === "read",
      ignoreInputs: true,
    }
  );

  return { mode, takeFocus: current?.chosen ?? false, choose };
};

/**
 * A song's chart. It opens to read Planning Center's saved PDF; editing is a mode people who
 * can edit choose. An empty chart opens straight into it, decided once when the arrangement
 * opens, so the first save (which fills the chart) doesn't send the editor away. The
 * arrangement and key live in the URL, shared with the song's page.
 */
export const ChordChartEditorPage = ({
  songId,
  search,
}: {
  songId: string;
  search: SongPageSearch;
}) => {
  const { data, error, isFetching, refetch } = useChordChartSong(songId);
  usePageTitle(data === undefined ? null : `${data.song.title} chart`);
  const access = useChordChartEditAccess();
  const canEdit = access === "editor";
  const { selection, show } = useSongSelection(
    songId,
    "/songs/$songId/chart",
    data?.arrangements,
    search,
    { current: true }
  );
  const openedSong = data?.song;
  useEffect(() => {
    if (openedSong !== undefined) {
      rememberRecentSong(openedSong);
    }
  }, [openedSong]);

  const arrangement = selection?.arrangement ?? null;
  const { mode, takeFocus, choose } = useChartMode(arrangement, access);

  if (data === undefined || selection === null) {
    return error === null ? (
      <ChordChartEditorPageSkeleton />
    ) : (
      <SongLoadError
        error={error}
        retrying={isFetching}
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }
  if (arrangement === null) {
    return <NoArrangements song={data.song} canCreate={canEdit} />;
  }
  const view: ChartViewProps = {
    song: data.song,
    arrangement,
    arrangements: selection.arrangements,
    chartKey: selection.key,
    onShow: show,
    takeFocus,
  };
  return mode === "edit" ? (
    <ChartEditor
      key={arrangement.id}
      {...view}
      onDone={() => {
        choose("read");
      }}
    />
  ) : (
    <ChartReader
      {...view}
      accessUnavailable={access === "unavailable"}
      onEdit={
        canEdit
          ? () => {
              choose("edit");
            }
          : null
      }
    />
  );
};
