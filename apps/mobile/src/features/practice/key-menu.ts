import { INSTRUMENT_NAMES } from "@pcobooster/planning-center-models/practice";
import type { TransposingInstrument } from "@pcobooster/planning-center-models/practice";
import type { NativeStackHeaderItemMenu } from "expo-router";

import { displayKey } from "../../lib/song-keys";
import { capoChoices, instrumentChoices, otherKeys } from "./key-choices";

type MenuItem = NativeStackHeaderItemMenu["menu"]["items"][number];

interface PlayedKey {
  /** The key the chart is written in, and the keys its arrangement already offers. */
  readonly writtenKey: string | null;
  readonly arrangementKeys: readonly (string | null)[];
  /** The key heard now; null when Planning Center doesn't say. */
  readonly soundingKey: string | null;
  /** The key chosen outside the arrangement's own. */
  readonly chosenKey: string | undefined;
  readonly capo: number;
  readonly instrument: TransposingInstrument | undefined;
  readonly onKey: (key: string) => void;
  readonly onCapo: (capo: number) => void;
  readonly onInstrument: (
    instrument: TransposingInstrument | undefined
  ) => void;
}

const state = (on: boolean) => (on ? ("on" as const) : ("off" as const));

const capoMenu = ({
  soundingKey,
  capo,
  onCapo,
}: Pick<PlayedKey, "soundingKey" | "capo" | "onCapo">): MenuItem => ({
  type: "submenu",
  label: capo === 0 ? "Capo" : `Capo ${capo}`,
  icon: { type: "sfSymbol", name: "guitars" },
  items: capoChoices(soundingKey).map((choice) => ({
    type: "action" as const,
    label: choice.capo === 0 ? "No capo" : `Capo ${choice.capo}`,
    description:
      choice.capo === 0 || choice.fingered === null
        ? undefined
        : `${displayKey(choice.fingered)} shapes`,
    state: state(choice.capo === capo),
    onPress: () => {
      onCapo(choice.capo);
    },
  })),
});

const instrumentMenu = ({
  soundingKey,
  instrument,
  onInstrument,
}: Pick<
  PlayedKey,
  "soundingKey" | "instrument" | "onInstrument"
>): MenuItem[] => {
  const choices = instrumentChoices(soundingKey);
  return choices.length === 0
    ? []
    : [
        {
          type: "submenu",
          label:
            instrument === undefined
              ? "Written for"
              : `For ${INSTRUMENT_NAMES[instrument]}`,
          icon: { type: "sfSymbol", name: "music.quarternote.3" },
          items: choices.map((choice) => ({
            type: "action" as const,
            label: choice.label,
            description:
              choice.written === null ? undefined : displayKey(choice.written),
            state: state(choice.instrument === instrument),
            onPress: () => {
              onInstrument(choice.instrument);
            },
          })),
        },
      ];
};

/** The chart menu's "Other keys", "Capo" and "Written for" submenus. Horns have no capo. */
export const keyMenuItems = ({
  writtenKey,
  arrangementKeys,
  soundingKey,
  chosenKey,
  capo,
  instrument,
  onKey,
  onCapo,
  onInstrument,
}: PlayedKey): MenuItem[] => {
  const keys = otherKeys(writtenKey, arrangementKeys);
  return [
    ...(keys.length === 0
      ? []
      : [
          {
            type: "submenu" as const,
            label: "Other keys",
            icon: { type: "sfSymbol" as const, name: "music.note" as const },
            items: keys.map((key) => ({
              type: "action" as const,
              label: displayKey(key),
              state: state(key === chosenKey),
              onPress: () => {
                onKey(key);
              },
            })),
          },
        ]),
    ...(instrument === undefined
      ? [capoMenu({ soundingKey, capo, onCapo })]
      : []),
    ...instrumentMenu({ soundingKey, instrument, onInstrument }),
  ];
};
