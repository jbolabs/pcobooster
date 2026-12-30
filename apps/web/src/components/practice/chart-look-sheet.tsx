import type { MusicalKey } from "@pcobooster/planning-center-models/chord-chart-chords";
import { CHART_MODES } from "@pcobooster/planning-center-models/practice";
import type { ChartMode } from "@pcobooster/planning-center-models/practice";
import { ChevronDown } from "@pcobooster/ui/icons";
import { useId } from "react";
import type { ReactNode } from "react";

import { capoChoices } from "@/components/practice/capo-choices";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel, FieldTitle } from "@/components/ui/field";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogTrigger,
} from "@/components/ui/responsive-dialog";
import {
  SelectionPickerOption,
  SelectionPickerShell,
} from "@/components/ui/selection-picker";

const MODE_LABELS = {
  chords: "Chords",
  numbers: "Numbers",
  lyrics: "Lyrics",
} as const satisfies Record<ChartMode, string>;

export interface CapoControls {
  /** The key heard; null when the chart's key is unknown, so shapes can't be named. */
  readonly sounding: MusicalKey | null;
  readonly capo: number;
  readonly onChoose: (capo: number) => void;
}

/**
 * How the chart reads, behind one button on phones: chords, numbers or lyrics, the capo, and the
 * text size. The button says the first two, because the chords shown depend on them.
 */
export const ChartLookSheet = ({
  mode,
  onMode,
  capo,
  textSize,
}: {
  /** Null while a file is up instead of the chart. */
  mode: ChartMode | null;
  onMode: (mode: ChartMode) => void;
  /** Null where a capo changes nothing, as with numbers. */
  capo: CapoControls | null;
  /** Null when the chart isn’t text. */
  textSize: ReactNode;
}) => {
  const capoId = useId();
  const label = [
    mode === null ? "Chart" : MODE_LABELS[mode],
    capo === null || capo.capo === 0 ? null : `Capo ${String(capo.capo)}`,
  ]
    .filter((part) => part !== null)
    .join(" · ");
  return (
    <ResponsiveDialog>
      <ResponsiveDialogTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            aria-label={`${label}. Change how the chart reads`}
          />
        }
      >
        {label}
        <ChevronDown data-icon="inline-end" />
      </ResponsiveDialogTrigger>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>Chart</ResponsiveDialogTitle>
        </ResponsiveDialogHeader>
        <div className="flex flex-col gap-4 max-md:px-4">
          <SelectionPickerShell layout="segment">
            {CHART_MODES.map((choice) => (
              <SelectionPickerOption
                key={choice}
                layout="segment"
                selected={choice === mode}
                onClick={() => {
                  onMode(choice);
                }}
              >
                {MODE_LABELS[choice]}
              </SelectionPickerOption>
            ))}
          </SelectionPickerShell>
          {capo === null ? null : (
            <Field>
              <FieldLabel htmlFor={capoId}>Capo</FieldLabel>
              <NativeSelect
                id={capoId}
                className="w-full"
                value={String(capo.capo)}
                onChange={(event) => {
                  capo.onChoose(Number(event.target.value));
                }}
              >
                {capoChoices(capo.sounding).map(({ fret, name, playedIn }) => (
                  <NativeSelectOption key={fret} value={String(fret)}>
                    {playedIn === null ? name : `${name}, ${playedIn}`}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
          )}
          {textSize === null ? null : (
            <div className="label-inset-field flex items-center justify-between">
              <FieldTitle>Text size</FieldTitle>
              {textSize}
            </div>
          )}
        </div>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};
