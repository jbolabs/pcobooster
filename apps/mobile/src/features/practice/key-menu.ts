import type { NativeStackHeaderItemMenu } from "expo-router";

import { displayKey } from "../../lib/song-keys";
import { capoChoices, otherKeys } from "./key-choices";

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
  readonly onKey: (key: string) => void;
  readonly onCapo: (capo: number) => void;
}

const state = (on: boolean) => (on ? ("on" as const) : ("off" as const));

/** The chart menu's "Other Keys" and "Capo" submenus. */
export const keyMenuItems = ({
  writtenKey,
  arrangementKeys,
  soundingKey,
  chosenKey,
  capo,
  onKey,
  onCapo,
}: PlayedKey): MenuItem[] => {
  const keys = otherKeys(writtenKey, arrangementKeys);
  return [
    ...(keys.length === 0
      ? []
      : [
          {
            type: "submenu" as const,
            label: "Other Keys",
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
    {
      type: "submenu" as const,
      label: capo === 0 ? "Capo" : `Capo ${capo}`,
      icon: { type: "sfSymbol" as const, name: "guitars" as const },
      items: capoChoices(soundingKey).map((choice) => ({
        type: "action" as const,
        label: choice.capo === 0 ? "No Capo" : `Capo ${choice.capo}`,
        description:
          choice.capo === 0 || choice.fingered === null
            ? undefined
            : `${displayKey(choice.fingered)} shapes`,
        state: state(choice.capo === capo),
        onPress: () => {
          onCapo(choice.capo);
        },
      })),
    },
  ];
};
