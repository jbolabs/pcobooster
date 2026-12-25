import type {
  SongPractice,
  TransposingInstrument,
} from "@pcobooster/planning-center-models/practice";
import type { NativeStackHeaderItemMenu } from "expo-router";
import { useState } from "react";
import { Settings } from "react-native";

import { hasChart, readChart } from "../songs/chart";
import type { ChartReading, ChartTarget } from "../songs/chart";
import type { ChordChartArrangement } from "../songs/detail";
import { decodeInstrument, INSTRUMENT_KEY } from "./instrument";
import { keyMenuItems } from "./key-menu";
import { playedKeyLabel } from "./played-key";
import {
  decodeSongCapos,
  SONG_CAPOS_KEY,
  songCapo,
  withSongCapo,
} from "./song-capos";

/** The chart as it is played: in the chosen key, fingered for the capo. */
export interface PlayedChart {
  readonly reading: ChartReading;
  readonly label: string;
  /** A key from outside the arrangement is showing. */
  readonly inOtherKey: boolean;
  readonly menuItems: NativeStackHeaderItemMenu["menu"]["items"];
}

/**
 * Reads the arrangement's chart in the key and capo it is played with. The capo is kept for the
 * arrangement and the instrument for every chart; `otherKey` belongs to the visit (the route), so a chart always opens in its plan's
 * key.
 */
export const usePlayedKey = (
  arrangement: ChordChartArrangement | undefined,
  target: ChartTarget | null,
  otherKey: string | undefined,
  onOtherKey: (key: string) => void
): PlayedChart | null => {
  const [saved, setSaved] = useState(() =>
    decodeSongCapos(Settings.get(SONG_CAPOS_KEY))
  );
  const [instrument, setInstrument] = useState(() =>
    decodeInstrument(Settings.get(INSTRUMENT_KEY))
  );
  if (arrangement === undefined || target === null || !hasChart(arrangement)) {
    return null;
  }
  const song: SongPractice = {
    key: otherKey,
    capo: songCapo(saved, arrangement.id),
  };
  const reading = readChart(arrangement, target, song, instrument);
  const chooseInstrument = (chosen: TransposingInstrument | undefined) => {
    setInstrument(chosen);
    Settings.set({ [INSTRUMENT_KEY]: chosen ?? "" });
  };
  const setCapo = (capo: number) => {
    // Another tab's chart may have saved since this one opened.
    const next = withSongCapo(
      decodeSongCapos(Settings.get(SONG_CAPOS_KEY)),
      arrangement.id,
      capo
    );
    setSaved(next);
    Settings.set({ [SONG_CAPOS_KEY]: next });
  };
  return {
    reading,
    label: playedKeyLabel(target, reading, song),
    inOtherKey: target.kind === "key" && otherKey !== undefined,
    menuItems:
      target.kind === "lyrics"
        ? []
        : keyMenuItems({
            writtenKey: arrangement.chordChartKey,
            arrangementKeys: arrangement.keys.map((key) => key.startingKey),
            soundingKey: reading.key,
            chosenKey: otherKey,
            capo: song.capo,
            instrument,
            onKey: onOtherKey,
            onCapo: setCapo,
            onInstrument: chooseInstrument,
          }),
  };
};
