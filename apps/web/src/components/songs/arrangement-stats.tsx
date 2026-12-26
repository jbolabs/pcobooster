import { ARRANGEMENT_METERS } from "@pcobooster/contracts/chord-charts";
import type {
  ArrangementDetailsInput,
  ChordChartArrangement,
} from "@pcobooster/contracts/http/chord-charts";
import {
  readTempoText,
  tappedTempo,
} from "@pcobooster/planning-center-models/click-track";
import { parseLengthText } from "@pcobooster/planning-center-models/plan-item-draft";
import {
  formatLength,
  keyContextLabel,
} from "@pcobooster/planning-center-models/song-detail";
import type { KeyOption } from "@pcobooster/planning-center-models/types";
import { useRef } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Metric, MetricButton } from "@/components/ui/metric";
import { Panel, PanelCells } from "@/components/ui/panel";
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover";
import { useChordChartEditAccess } from "@/hooks/use-chord-chart-access";
import { useSaveArrangementDetails } from "@/hooks/use-chord-chart-song";
import { useDraftPopover } from "@/hooks/use-persist-on-close-popover";

/** What a number shows when Planning Center doesn't set it, as on a person's page. */
const UNSET = "-";
/** The same for someone who can set it. */
const ADD = "Add";

/** Fills in the tempo someone taps along to. */
const TapButton = ({ onTempo }: { onTempo: (text: string) => void }) => {
  const taps = useRef<number[]>([]);
  return (
    <Button
      type="button"
      variant="secondary"
      onPointerDown={(event) => {
        taps.current = [...taps.current, event.timeStamp];
        const tempo = tappedTempo(taps.current);
        if (tempo !== null) {
          onTempo(String(tempo));
        }
      }}
    >
      Tap
    </Button>
  );
};

/** A number whose field opens over it and saves as it closes. */
const TextMetric = ({
  label,
  value,
  text,
  placeholder,
  inputMode,
  note,
  onSave,
  canTap = false,
}: {
  label: string;
  value: string | null;
  /** The value as it is typed. */
  text: string;
  placeholder: string;
  inputMode?: "decimal";
  note?: string;
  onSave: (text: string) => void;
  /** Whether the value can be tapped in too. */
  canTap?: boolean;
}) => {
  const {
    draft,
    setDraft,
    open,
    handleOpenChange,
    closeAndPersist,
    contentRef,
  } = useDraftPopover({ value: text, onPersist: onSave });
  return (
    <li className="flex min-w-0">
      <ResponsivePopover open={open} onOpenChange={handleOpenChange}>
        <ResponsivePopoverTrigger
          render={
            <MetricButton
              label={label}
              value={value ?? ADD}
              unset={value === null}
            />
          }
        />
        <ResponsivePopoverContent
          ref={contentRef}
          title={label}
          showTitle
          align="start"
          className="w-52"
        >
          <form
            className="flex flex-col gap-2 p-2 max-md:px-3 max-md:pb-4"
            onSubmit={(event) => {
              event.preventDefault();
              closeAndPersist();
            }}
          >
            <div className="flex items-center gap-2">
              <Input
                aria-label={label}
                placeholder={placeholder}
                inputMode={inputMode}
                autoComplete="off"
                enterKeyHint="done"
                value={draft}
                onChange={(event) => {
                  setDraft(event.target.value);
                }}
              />
              {canTap ? <TapButton onTempo={setDraft} /> : null}
            </div>
            {note === undefined ? null : (
              <p className="text-muted-foreground px-1 text-xs">{note}</p>
            )}
          </form>
        </ResponsivePopoverContent>
      </ResponsivePopover>
    </li>
  );
};

type DetailsChange = Pick<ArrangementDetailsInput, "bpm" | "length" | "meter">;

const MeterMetric = ({
  meter,
  onSave,
}: {
  meter: string | null;
  onSave: (change: DetailsChange) => void;
}) => (
  <li className="flex min-w-0">
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <MetricButton
            label="Meter"
            value={meter ?? ADD}
            unset={meter === null}
          />
        }
      />
      <DropdownMenuContent align="start" className="w-32">
        <DropdownMenuRadioGroup value={meter ?? ""}>
          {ARRANGEMENT_METERS.map((option) => (
            <DropdownMenuRadioItem
              key={option}
              value={option}
              closeOnClick
              onClick={() => {
                if (option !== meter) {
                  onSave({ meter: option });
                }
              }}
            >
              {option}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  </li>
);

const EditableStats = ({
  songId,
  arrangement,
}: {
  songId: string;
  arrangement: ChordChartArrangement;
}) => {
  const { shown, save } = useSaveArrangementDetails(songId, arrangement);
  const length = shown.length === null ? null : formatLength(shown.length);
  return (
    <>
      <TextMetric
        label="Tempo"
        value={shown.bpm === null ? null : `${shown.bpm} bpm`}
        text={shown.bpm === null ? "" : String(shown.bpm)}
        placeholder="72"
        inputMode="decimal"
        onSave={(text) => {
          const bpm = readTempoText(text);
          if (bpm === null) {
            toast.error("Tempo must be a number from 20 to 400.");
            return;
          }
          save({ bpm });
        }}
        canTap
      />
      <MeterMetric meter={shown.meter} onSave={save} />
      <TextMetric
        label="Length"
        value={length}
        text={length ?? ""}
        placeholder="m:ss"
        note="Changes upcoming plans too"
        onSave={(text) => {
          const parsed = parseLengthText(text);
          if (parsed.error !== null) {
            toast.error(parsed.error);
            return;
          }
          save({ length: parsed.length ?? 0 });
        }}
      />
    </>
  );
};

const ReadOnlyStats = ({
  arrangement: { bpm, meter, length },
}: {
  arrangement: ChordChartArrangement;
}) => (
  <>
    <Metric label="Tempo" value={bpm === null ? UNSET : `${bpm} bpm`} />
    <Metric label="Meter" value={meter ?? UNSET} />
    <Metric
      label="Length"
      value={(length === null ? null : formatLength(length)) ?? UNSET}
    />
  </>
);

/**
 * Key, tempo, meter, and length, always all four, so arrangements read the same way. People who
 * can edit songs change the last three here; Planning Center keeps archived arrangements as is.
 */
export const ArrangementStats = ({
  songId,
  arrangement,
  chartKey,
}: {
  songId: string;
  arrangement: ChordChartArrangement;
  chartKey: KeyOption | null;
}) => {
  const canEdit =
    useChordChartEditAccess() === "editor" && !arrangement.archived;
  return (
    <Panel>
      <PanelCells className="grid-cols-2 @3xl:grid-cols-4">
        <Metric
          label="Key"
          value={chartKey === null ? UNSET : keyContextLabel(chartKey)}
        />
        {canEdit ? (
          <EditableStats
            key={arrangement.id}
            songId={songId}
            arrangement={arrangement}
          />
        ) : (
          <ReadOnlyStats arrangement={arrangement} />
        )}
      </PanelCells>
    </Panel>
  );
};
