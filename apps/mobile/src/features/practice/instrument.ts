import { TRANSPOSING_INSTRUMENTS } from "@pcobooster/planning-center-models/practice";
import { Option, Schema } from "effect";
import { flow } from "effect/Function";

/** What this phone's musician plays, kept on the device: every chart opens written for it. */
export const INSTRUMENT_KEY = "practice-instrument";

/** The saved instrument; undefined for concert pitch and anything unknown. */
export const decodeInstrument = flow(
  Schema.decodeUnknownOption(Schema.Literals(TRANSPOSING_INSTRUMENTS)),
  Option.getOrUndefined
);
