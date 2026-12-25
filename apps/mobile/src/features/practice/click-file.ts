import {
  CLICK_SOUNDS,
  countIn,
} from "@pcobooster/planning-center-models/click-track";
import type {
  ClickLevel,
  ClickTrack,
} from "@pcobooster/planning-center-models/click-track";

/** Plenty for a click, and small: ten minutes come to under five megabytes. */
const SAMPLE_RATE = 8000;
const TRACK_MINUTES = 10;
const SECONDS_PER_MINUTE = 60;
const HEADER_BYTES = 44;
/** 8-bit PCM is unsigned: silence is 128. */
const SILENCE = 128;
const LOUDEST = 127;
const CLICK_SECONDS = 0.04;
/** How fast each click dies away; by its end it is silent. */
const DECAY_PER_SECOND = 140;

const header = (samples: number): Uint8Array => {
  const bytes = new Uint8Array(HEADER_BYTES);
  const view = new DataView(bytes.buffer);
  const ascii = (offset: number, text: string) => {
    for (let index = 0; index < text.length; index += 1) {
      view.setUint8(offset + index, text.codePointAt(index) ?? 0);
    }
  };
  ascii(0, "RIFF");
  view.setUint32(4, HEADER_BYTES - 8 + samples, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true);
  // PCM, one channel, the sample rate, bytes per second, block align, bits per sample.
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  ascii(36, "data");
  view.setUint32(40, samples, true);
  return bytes;
};

const pcm = (
  levels: readonly ClickLevel[],
  secondsPerClick: number
): Uint8Array => {
  const samples = new Uint8Array(
    Math.round(levels.length * secondsPerClick * SAMPLE_RATE)
  ).fill(SILENCE);
  const strike = Math.round(CLICK_SECONDS * SAMPLE_RATE);
  for (const [place, level] of levels.entries()) {
    const { pitch, volume } = CLICK_SOUNDS[level];
    const start = Math.round(place * secondsPerClick * SAMPLE_RATE);
    for (let index = 0; index < strike; index += 1) {
      const time = index / SAMPLE_RATE;
      samples[start + index] = Math.round(
        SILENCE +
          LOUDEST *
            volume *
            Math.sin(2 * Math.PI * pitch * time) *
            Math.exp(-DECAY_PER_SECOND * time)
      );
    }
  }
  return samples;
};

/**
 * The click as a WAV file: the count-in, then the bar for ten minutes. The system player leaves a
 * gap when it loops a file, so the bars are written out instead.
 */
export const clickFile = (track: ClickTrack): Uint8Array<ArrayBuffer> => {
  const intro = pcm(countIn(track), track.secondsPerClick);
  const bar = pcm(track.bar, track.secondsPerClick);
  const bars = Math.ceil(
    (TRACK_MINUTES * SECONDS_PER_MINUTE * SAMPLE_RATE) / bar.length
  );
  const samples = intro.length + bars * bar.length;
  const file = new Uint8Array(HEADER_BYTES + samples);
  file.set(header(samples));
  file.set(intro, HEADER_BYTES);
  for (let index = 0; index < bars; index += 1) {
    file.set(bar, HEADER_BYTES + intro.length + index * bar.length);
  }
  return file;
};
