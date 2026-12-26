import { isPlanningCenterPathId } from "@pcobooster/api/modules/planning-center/path-ids";
import { normalizeKeyOption } from "@pcobooster/api/modules/planning-center/plan-items-shared";
import { PlanningCenterApiError } from "@pcobooster/api/planning-center/api-error";
import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import type {
  ArrangementResponse,
  PlanningCenterSongsService,
} from "@pcobooster/api/planning-center/services/songs-service";
import {
  CHORD_CHART_CHORD_COLORS,
  CHORD_CHART_FONT_SIZES,
  CHORD_CHART_MARGINS,
  CHORD_CHART_MAX_COLUMNS,
  CHORD_CHART_ORIENTATIONS,
  CHORD_CHART_PAGE_SIZES,
} from "@pcobooster/contracts/chord-charts";
import { Conflict } from "@pcobooster/contracts/faults/conflict";
import { ExternalServiceFailure } from "@pcobooster/contracts/faults/external-service-failure";
import { NotFound } from "@pcobooster/contracts/faults/not-found";
import type {
  ArrangementDetailsInput,
  ArrangementKeyInput,
  ArrangementKeyNameInput,
  ChordChartArrangement,
  ChordChartCreateInput,
  ChordChartLayout,
  ChordChartPdf,
  ChordChartPdfInput,
  ChordChartSong,
  ChordChartSongCreateInput,
  ChordChartSongOutput,
  ChordChartUpdateInput,
  SongDetailsInput,
} from "@pcobooster/contracts/http/chord-charts";
import {
  isNonEmptyString,
  isNumber,
  isString,
} from "@pcobooster/planning-center-models/json";
import type {
  JsonObject,
  JsonValue,
} from "@pcobooster/planning-center-models/json";
import type {
  KeyOption,
  PCResource,
} from "@pcobooster/planning-center-models/types";
import { Effect, Stream } from "effect";

export type ChordChartSongsService = Pick<
  PlanningCenterSongsService,
  | "getSong"
  | "getSongArrangementsForEditing"
  | "getArrangement"
  | "updateArrangement"
  | "createArrangement"
  | "createKey"
  | "updateKey"
  | "createSong"
  | "openChartAttachment"
>;

const toText = (value: JsonValue | undefined): string =>
  isString(value) ? value : "";

const toTextOrNull = (value: JsonValue | undefined): string | null =>
  isNonEmptyString(value) ? value : null;

const toNumberOrNull = (value: JsonValue | undefined): number | null =>
  isNumber(value) && Number.isFinite(value) ? value : null;

/** A positive number, such as a tempo or length; Services reports unset ones as 0 or null. */
const toPositiveOrNull = (value: JsonValue | undefined): number | null => {
  const number = toNumberOrNull(value);
  return number !== null && number > 0 ? number : null;
};

/** Text with its surrounding whitespace removed; blank text reads as unset. */
const toTrimmedOrNull = (value: JsonValue | undefined): string | null => {
  const text = isString(value) ? value.trim() : "";
  return text === "" ? null : text;
};

const toSequence = (value: JsonValue | undefined): string[] =>
  Array.isArray(value)
    ? value.flatMap((label) => {
        const text = isString(label) ? label.trim() : "";
        return text === "" ? [] : [text];
      })
    : [];

const toCcliNumber = (value: JsonValue | undefined): number | null => {
  const number = toPositiveOrNull(value);
  return number !== null && Number.isSafeInteger(number) ? number : null;
};

/** Values outside what the editor offers read as unset rather than failing the response. */
const oneOf = <Value extends string | number>(
  allowed: readonly Value[],
  value: JsonValue | undefined
): Value | null => allowed.find((option) => option === value) ?? null;

const toColumns = (value: JsonValue | undefined): number | null => {
  const columns = toNumberOrNull(value);
  return columns !== null &&
    Number.isInteger(columns) &&
    columns >= 1 &&
    columns <= CHORD_CHART_MAX_COLUMNS
    ? columns
    : null;
};

const toChordColor = (value: JsonValue | undefined): number | null => {
  const color = toNumberOrNull(value);
  return color !== null &&
    Number.isInteger(color) &&
    color >= 0 &&
    color < CHORD_CHART_CHORD_COLORS.length
    ? color
    : null;
};

const belongsToArrangement = (key: PCResource, arrangementId: string) => {
  const relationship = key.relationships?.arrangement?.data;
  return (
    relationship === undefined ||
    relationship === null ||
    (!Array.isArray(relationship) && relationship.id === arrangementId)
  );
};

const arrangementKeys = (
  included: readonly PCResource[],
  arrangementId: string
): KeyOption[] => {
  const keys: KeyOption[] = [];
  for (const item of included) {
    if (item.type === "Key" && belongsToArrangement(item, arrangementId)) {
      keys.push(normalizeKeyOption(item));
    }
  }
  return keys;
};

export const normalizeChordChartArrangement = (
  resource: PCResource,
  included: readonly PCResource[]
): ChordChartArrangement => {
  const { attributes } = resource;
  return {
    id: resource.id,
    name: toText(attributes.name),
    archived: isNonEmptyString(attributes.archived_at),
    chordChart: toText(attributes.chord_chart),
    chordChartKey: toTextOrNull(attributes.chord_chart_key),
    lyrics: toText(attributes.lyrics),
    keys: arrangementKeys(included, resource.id),
    layout: {
      font: toTextOrNull(attributes.chord_chart_font),
      fontSize: oneOf(CHORD_CHART_FONT_SIZES, attributes.chord_chart_font_size),
      columns: toColumns(attributes.chord_chart_columns),
      chordColor: toChordColor(attributes.chord_chart_chord_color),
      pageSize: oneOf(CHORD_CHART_PAGE_SIZES, attributes.print_page_size),
      orientation: oneOf(
        CHORD_CHART_ORIENTATIONS,
        attributes.print_orientation
      ),
      margin: oneOf(CHORD_CHART_MARGINS, attributes.print_margin),
    },
    updatedAt: toTextOrNull(attributes.updated_at),
    length: toPositiveOrNull(attributes.length),
    bpm: toPositiveOrNull(attributes.bpm),
    meter: toTrimmedOrNull(attributes.meter),
    sequence: toSequence(attributes.sequence),
    notes: toTrimmedOrNull(attributes.notes),
  };
};

const normalizeChordChartSong = (resource: PCResource): ChordChartSong => {
  const { attributes } = resource;
  return {
    id: resource.id,
    title: toText(attributes.title),
    author: toText(attributes.author),
    ccliNumber: toCcliNumber(attributes.ccli_number),
    copyright: toTrimmedOrNull(attributes.copyright),
    notes: toTrimmedOrNull(attributes.notes),
  };
};

const normalizeArrangementResponse = (response: ArrangementResponse) =>
  normalizeChordChartArrangement(response.data, response.included);

/**
 * Only fields the caller sent are written. Services reports print settings with the
 * organization's defaults filled in, so writing unchanged ones would pin those defaults.
 */
export const buildChordChartAttributes = (input: {
  readonly chordChart: string;
  readonly chordChartKey: string | null;
  readonly layout?: Partial<ChordChartLayout>;
  readonly name?: string;
}): JsonObject => {
  const attributes: JsonObject = {
    chord_chart: input.chordChart,
    chord_chart_key: input.chordChartKey,
  };
  if (input.name !== undefined) {
    attributes.name = input.name;
  }
  const layout = input.layout ?? {};
  const fields: [keyof ChordChartLayout, string][] = [
    ["font", "chord_chart_font"],
    ["fontSize", "chord_chart_font_size"],
    ["columns", "chord_chart_columns"],
    ["chordColor", "chord_chart_chord_color"],
    ["pageSize", "print_page_size"],
    ["orientation", "print_orientation"],
    ["margin", "print_margin"],
  ];
  // A null resets the setting to the organization default.
  for (const [field, attribute] of fields) {
    const value = layout[field];
    if (value !== undefined) {
      attributes[attribute] = value;
    }
  }
  return attributes;
};

export const getChordChartSong = (
  songId: string,
  songs: ChordChartSongsService
): Effect.Effect<ChordChartSongOutput, PlanningCenterError> =>
  Effect.map(
    Effect.all(
      [songs.getSong(songId), songs.getSongArrangementsForEditing(songId)],
      { concurrency: "unbounded" }
    ),
    ([song, arrangements]) => ({
      song: normalizeChordChartSong(song),
      arrangements: arrangements.data.map((arrangement) =>
        normalizeChordChartArrangement(arrangement, arrangements.included)
      ),
    })
  );

export interface PreparedChordChartUpdate {
  readonly songId: string;
  readonly arrangementId: string;
  readonly attributes: JsonObject;
}

/**
 * Refuses to overwrite a chart someone saved in Services after this edit began. An edit that
 * names no version is refused too whenever Services reports one, so nothing saves blind; only
 * an arrangement Services reports no version for skips the check.
 */
export const prepareChordChartUpdate = (
  input: ChordChartUpdateInput,
  songs: ChordChartSongsService
): Effect.Effect<PreparedChordChartUpdate, PlanningCenterError | Conflict> =>
  Effect.gen(function* checkForNewerChart() {
    const current = yield* songs.getArrangement(
      input.songId,
      input.arrangementId
    );
    const currentUpdatedAt = toTextOrNull(current.data.attributes.updated_at);
    if (currentUpdatedAt !== null && currentUpdatedAt !== input.baseUpdatedAt) {
      return yield* new Conflict({
        message:
          "Someone changed this arrangement in Planning Center since you opened it.",
        reason: "arrangement-updated",
      });
    }
    return {
      songId: input.songId,
      arrangementId: input.arrangementId,
      attributes: buildChordChartAttributes(input),
    };
  });

export const commitChordChartUpdate = (
  prepared: PreparedChordChartUpdate,
  songs: ChordChartSongsService
): Effect.Effect<ChordChartArrangement, PlanningCenterError> =>
  Effect.map(
    songs.updateArrangement(
      prepared.songId,
      prepared.arrangementId,
      prepared.attributes
    ),
    normalizeArrangementResponse
  );

export const createChordChartArrangement = (
  input: ChordChartCreateInput,
  songs: ChordChartSongsService
): Effect.Effect<ChordChartArrangement, PlanningCenterError> =>
  Effect.map(
    songs.createArrangement(input.songId, buildChordChartAttributes(input)),
    normalizeArrangementResponse
  );

/** The fields that were sent; Services and the contract name these the same. */
const sentAttributes = (
  details: Readonly<Record<string, JsonValue | undefined>>
): JsonObject =>
  Object.fromEntries(
    Object.entries(details).flatMap(([name, value]) =>
      value === undefined ? [] : [[name, value]]
    )
  );

/** Writes only the details sent, so an edit made meanwhile in Services is kept. */
export const updateArrangementDetails = (
  { songId, arrangementId, ...details }: ArrangementDetailsInput,
  songs: Pick<ChordChartSongsService, "updateArrangement">
): Effect.Effect<ChordChartArrangement, PlanningCenterError> =>
  Effect.map(
    songs.updateArrangement(songId, arrangementId, sentAttributes(details)),
    normalizeArrangementResponse
  );

export const addArrangementKey = (
  { songId, arrangementId, startingKey }: ArrangementKeyInput,
  songs: Pick<ChordChartSongsService, "createKey">
): Effect.Effect<KeyOption, PlanningCenterError> =>
  Effect.map(
    songs.createKey(songId, arrangementId, { starting_key: startingKey }),
    normalizeKeyOption
  );

export const nameArrangementKey = (
  { songId, arrangementId, keyId, name }: ArrangementKeyNameInput,
  songs: Pick<ChordChartSongsService, "updateKey">
): Effect.Effect<KeyOption, PlanningCenterError> =>
  Effect.map(
    songs.updateKey(songId, arrangementId, keyId, { name }),
    normalizeKeyOption
  );

export const updateSongDetails = (
  { songId, ...details }: SongDetailsInput,
  songs: Pick<PlanningCenterSongsService, "updateSong">
): Effect.Effect<ChordChartSong, PlanningCenterError> =>
  Effect.map(
    songs.updateSong(songId, sentAttributes(details)),
    normalizeChordChartSong
  );

const DEFAULT_ARRANGEMENT_NAME = "Default";

const buildSongAttributes = (input: ChordChartSongCreateInput): JsonObject => {
  const attributes: JsonObject = { title: input.title };
  if (input.author !== undefined && input.author !== "") {
    attributes.author = input.author;
  }
  if (input.copyright !== undefined && input.copyright !== "") {
    attributes.copyright = input.copyright;
  }
  if (input.ccliNumber !== undefined) {
    attributes.ccli_number = input.ccliNumber;
  }
  return attributes;
};

/**
 * Adds a song and makes sure it has an arrangement to write the chart in: Services may
 * create a default one itself, and otherwise this does. At most three requests.
 */
export const createChordChartSong = <E = never, R = never>(
  input: ChordChartSongCreateInput,
  songs: ChordChartSongsService,
  onSongCreated: Effect.Effect<void, E, R> = Effect.void
): Effect.Effect<ChordChartSongOutput, PlanningCenterError | E, R> =>
  Effect.gen(function* addSong() {
    const song = yield* songs.createSong(buildSongAttributes(input));
    yield* onSongCreated;
    const existing = yield* songs.getSongArrangementsForEditing(song.id);
    const arrangements = existing.data.map((arrangement) =>
      normalizeChordChartArrangement(arrangement, existing.included)
    );
    if (arrangements.length === 0) {
      const created = yield* songs.createArrangement(
        song.id,
        buildChordChartAttributes({
          name: DEFAULT_ARRANGEMENT_NAME,
          chordChart: "",
          chordChartKey: null,
        })
      );
      arrangements.push(normalizeArrangementResponse(created));
    }
    return { song: normalizeChordChartSong(song), arrangements };
  });

const PDF_DOWNLOAD_TIMEOUT_MS = 15_000;
/** Services' charts are tens of kilobytes; the limit keeps a bad link from filling memory. */
export const CHORD_CHART_PDF_MAX_BYTES = 8 * 1024 * 1024;
const BASE64_CHUNK_BYTES = 0x80_00;

/** Base64 without Node's Buffer, which Workers only have with compatibility flags. */
export const bytesToBase64 = (bytes: Uint8Array): string => {
  let binary = "";
  for (let start = 0; start < bytes.length; start += BASE64_CHUNK_BYTES) {
    binary += String.fromCodePoint(
      ...bytes.subarray(start, start + BASE64_CHUNK_BYTES)
    );
  }
  return btoa(binary);
};

export interface ChordChartPdfDependencies {
  readonly songs: Pick<ChordChartSongsService, "openChartAttachment">;
  readonly fetch: typeof globalThis.fetch;
}

const pdfFailure = (message: string, cause?: unknown) =>
  new ExternalServiceFailure({ message, service: "planning-center", cause });

/**
 * Reads the body up to `CHORD_CHART_PDF_MAX_BYTES`, stopping the download past it. Null when
 * the file is larger, so each caller decides whether that is a failure or a link to open.
 */
export const readPdfBytes = (
  response: Response
): Effect.Effect<Uint8Array | null, ExternalServiceFailure> =>
  Effect.gen(function* readLimited() {
    const declared = Number(response.headers.get("Content-Length"));
    if (declared > CHORD_CHART_PDF_MAX_BYTES) {
      yield* Effect.promise(async () => {
        try {
          await response.body?.cancel();
        } catch {
          // Stopping the download is best effort; the size already decides the answer.
        }
      });
      return null;
    }
    const { body } = response;
    if (body === null) {
      return new Uint8Array();
    }
    let total = 0;
    // The stream cancels the download when it stops early: past the limit, or interrupted
    // because the caller left.
    const chunks = yield* Stream.fromReadableStream({
      evaluate: () => body,
      onError: (cause) =>
        pdfFailure("The chart’s PDF could not be read.", cause),
    }).pipe(
      Stream.takeWhile((chunk) => {
        total += chunk.byteLength;
        return total <= CHORD_CHART_PDF_MAX_BYTES;
      }),
      Stream.runCollect
    );
    if (total > CHORD_CHART_PDF_MAX_BYTES) {
      return null;
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return bytes;
  });

const PLANNING_CENTER_NOT_FOUND = 404;

/**
 * The PDF Services itself renders from the saved chart: a key's chord chart, or the lyrics
 * sheet. Two requests: Planning Center's `open` action, then the file it points to.
 */
export const getChordChartPdf = (
  input: ChordChartPdfInput,
  { songs, fetch }: ChordChartPdfDependencies
): Effect.Effect<
  ChordChartPdf,
  PlanningCenterError | ExternalServiceFailure | NotFound
> =>
  Effect.gen(function* renderChart() {
    const ids = [input.songId, input.arrangementId];
    if (input.keyId !== undefined) {
      ids.push(input.keyId);
    }
    if (!ids.every(isPlanningCenterPathId)) {
      return yield* new NotFound({
        message: "Planning Center has no chart at this link.",
        resource: "chart",
      });
    }
    const arrangementPath = `/services/v2/songs/${input.songId}/arrangements/${input.arrangementId}`;
    const attachmentPath =
      input.keyId === undefined
        ? `${arrangementPath}/attachments/lyric_chart-${input.arrangementId}`
        : `${arrangementPath}/keys/${input.keyId}/attachments/chord_chart-${input.keyId}--`;
    const url = yield* songs.openChartAttachment(attachmentPath).pipe(
      // Services has not rendered this chart (or the song, arrangement, or key is gone).
      Effect.mapError((error) =>
        error instanceof PlanningCenterApiError &&
        error.status === PLANNING_CENTER_NOT_FOUND
          ? new NotFound({
              message: "Planning Center has no chart at this link.",
              resource: "chart",
            })
          : error
      )
    );
    if (!url.startsWith("https://")) {
      return yield* pdfFailure(
        "Planning Center did not return a secure link to the chart’s PDF."
      );
    }
    const response = yield* Effect.tryPromise({
      try: async (signal) =>
        await fetch(url, {
          signal: AbortSignal.any([
            signal,
            AbortSignal.timeout(PDF_DOWNLOAD_TIMEOUT_MS),
          ]),
        }),
      catch: (cause) =>
        pdfFailure("The chart’s PDF could not be downloaded.", cause),
    });
    if (!response.ok) {
      return yield* pdfFailure(
        `The chart’s PDF download answered ${String(response.status)}.`
      );
    }
    const bytes = yield* readPdfBytes(response);
    if (bytes === null) {
      return yield* pdfFailure("The chart’s PDF is too large to preview.");
    }
    return { data: bytesToBase64(bytes) };
  });
