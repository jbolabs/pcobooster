/**
 * A song's files for an assistant: what is attached to the song, its arrangements, and their
 * keys, and the text of one PDF or plain text file. A page without text, such as a scan, comes as a
 * picture. A link is never returned: Planning Center's links open the file for anyone who has them.
 */
import { drawPdfPage } from "@pcobooster/api/modules/assistant/page-picture";
import { normalizeArrangements } from "@pcobooster/api/modules/planning-center/get-song-options";
import { isPlanningCenterPathId } from "@pcobooster/api/modules/planning-center/path-ids";
import {
  isPdf,
  readProviderFile,
} from "@pcobooster/api/modules/planning-center/plan-files";
import {
  arrangementPath,
  secureLink,
  toSongAttachment,
} from "@pcobooster/api/modules/planning-center/song-attachments";
import type {
  SongAttachment,
  SongAttachmentsService,
} from "@pcobooster/api/modules/planning-center/song-attachments";
import type { PlanningCenterError } from "@pcobooster/api/planning-center/core-client";
import { ExternalServiceFailure } from "@pcobooster/contracts/faults/external-service-failure";
import { InvalidInput } from "@pcobooster/contracts/faults/invalid-input";
import { NotFound } from "@pcobooster/contracts/faults/not-found";
import { Effect } from "effect";
import { extractText, getDocumentProxy } from "unpdf";

/** Collections one listing reads, a request each: the song's, its arrangements', then their keys'. */
export const MAX_FILE_COLLECTIONS = 24;
const COLLECTION_CONCURRENCY = 4;
/** Pages one call reads, and the characters kept of each: an answer must fit in a conversation. */
export const PAGES_PER_READ = 8;
export const MAX_PAGE_CHARACTERS = 6000;

const PLAIN_TEXT_EXTENSION = /\.(?:txt|cho|chopro|crd|pro)$/iu;
const LINE_END = /\r\n?/gu;

export interface SongFile {
  readonly id: string;
  readonly name: string;
  readonly kind: SongAttachment["kind"];
  readonly sizeBytes: number | null;
  readonly arrangementId: string | null;
  readonly arrangement: string | null;
  readonly keyId: string | null;
  readonly key: string | null;
  /** Planning Center draws this chart from the lyrics and chords typed into the arrangement. */
  readonly drawnFromTypedLyrics: boolean;
  /** `read_song_file` can read it. */
  readonly readable: boolean;
}

interface FilePage {
  readonly page: number;
  readonly text: string;
}

export interface SongFileText {
  readonly name: string;
  readonly totalPages: number;
  readonly pages: readonly FilePage[];
  /** Set when the file has more pages. */
  readonly nextPage: number | null;
  readonly note: string | null;
}

export interface SongFileReading {
  readonly answer: SongFileText;
  /** The page the note names, as a PNG. */
  readonly picture: Uint8Array | null;
}

export type SongFilesService = SongAttachmentsService;

interface FileOwner {
  readonly path: string;
  readonly arrangementId: string | null;
  readonly arrangement: string | null;
  readonly keyId: string | null;
  readonly key: string | null;
}

const isPlainText = ({ contentType, filename }: SongAttachment): boolean =>
  contentType?.toLowerCase().startsWith("text/plain") === true ||
  PLAIN_TEXT_EXTENSION.test(filename);

const isReadable = (file: SongAttachment): boolean =>
  file.downloadable && (file.kind === "pdf" || isPlainText(file));

export const listSongFiles = (
  songId: string,
  songs: Pick<
    SongFilesService,
    "getSongArrangementsWithKeys" | "getAttachmentsPage"
  >
): Effect.Effect<
  { readonly files: readonly SongFile[]; readonly truncated: boolean },
  PlanningCenterError
> =>
  Effect.gen(function* listFiles() {
    const arrangements = normalizeArrangements(
      yield* songs.getSongArrangementsWithKeys(songId)
    ).filter(({ archived }) => !archived);
    const owners: FileOwner[] = [
      ...arrangements.map(({ id, name }) => ({
        path: arrangementPath(songId, id),
        arrangementId: id,
        arrangement: name,
        keyId: null,
        key: null,
      })),
      {
        path: `/services/v2/songs/${songId}`,
        arrangementId: null,
        arrangement: null,
        keyId: null,
        key: null,
      },
      ...arrangements.flatMap(({ id, name, keys }) =>
        keys.map((key) => ({
          path: `${arrangementPath(songId, id)}/keys/${key.id}`,
          arrangementId: id,
          arrangement: name,
          keyId: key.id,
          key: key.startingKey,
        }))
      ),
    ];
    const pages = yield* Effect.forEach(
      owners.slice(0, MAX_FILE_COLLECTIONS),
      ({ path, ...owner }) =>
        Effect.map(
          songs.getAttachmentsPage(`${path}/attachments`),
          ({ data, next }) => ({ data, next, owner })
        ),
      { concurrency: COLLECTION_CONCURRENCY }
    );
    const files = new Map<string, SongFile>();
    for (const { data, owner } of pages) {
      for (const resource of data) {
        const file = toSongAttachment(resource, owner.keyId);
        if (file !== null && !files.has(file.id)) {
          files.set(file.id, {
            id: file.id,
            name: file.name,
            kind: file.kind,
            sizeBytes: file.fileSize,
            ...owner,
            drawnFromTypedLyrics: file.chart !== undefined,
            readable: isReadable(file),
          });
        }
      }
    }
    return {
      files: [...files.values()],
      truncated:
        owners.length > MAX_FILE_COLLECTIONS ||
        pages.some(({ next }) => next !== null),
    };
  });

const cutPage = (text: string): string =>
  text.length > MAX_PAGE_CHARACTERS
    ? `${text.slice(0, MAX_PAGE_CHARACTERS)}\n(The rest of this page is left out.)`
    : text;

const noPage = () =>
  new InvalidInput({ message: "This file doesn't have that many pages." });

const extractPages = (bytes: Uint8Array, fromPage: number) =>
  Effect.acquireUseRelease(
    Effect.tryPromise({
      try: async () => await getDocumentProxy(bytes),
      catch: (cause) =>
        new ExternalServiceFailure({
          message: "This PDF is damaged or locked with a password.",
          service: "planning-center",
          cause,
        }),
    }),
    (document) =>
      Effect.tryPromise({
        try: async () =>
          await extractText(document, {
            pages: Array.from(
              { length: PAGES_PER_READ },
              (_, index) => fromPage + index
            ),
          }),
        catch: (cause) =>
          new ExternalServiceFailure({
            message: "This PDF's text could not be read.",
            service: "planning-center",
            cause,
          }),
      }),
    (document) =>
      Effect.promise(async () => {
        await document.loadingTask.destroy();
      })
  );

/**
 * Up to `PAGES_PER_READ` pages of text and one picture: of the first page without text, or of
 * `fromPage` when asked. The answer stops before a second page that needs a picture.
 */
const readPdf = (
  name: string,
  bytes: Uint8Array,
  fromPage: number,
  asPicture: boolean
): Effect.Effect<SongFileReading, ExternalServiceFailure | InvalidInput> =>
  Effect.gen(function* readPages() {
    // PDF.js takes over the bytes it is given, and a picture needs them again.
    const { totalPages, text } = yield* extractPages(
      new Uint8Array(bytes),
      fromPage
    );
    if (fromPage > totalPages) {
      return yield* noPage();
    }
    const read = text.map((pageText, index) => ({
      page: fromPage + index,
      text: cutPage(pageText.trim()),
    }));
    const withoutText = read.filter((page) => page.text === "");
    const pictured = asPicture ? fromPage : withoutText[0]?.page;
    const stop =
      withoutText.find(({ page }) => page !== pictured)?.page ??
      fromPage + PAGES_PER_READ;
    const answer = {
      name,
      totalPages,
      pages: read.filter(({ page }) => page < stop),
      nextPage: stop > totalPages ? null : stop,
    };
    if (pictured === undefined) {
      return { answer: { ...answer, note: null }, picture: null };
    }
    const picture = yield* drawPdfPage(bytes, pictured);
    return {
      answer: {
        ...answer,
        note:
          picture === null
            ? `Page ${pictured} is too detailed to send as a picture.`
            : `Page ${pictured} is attached as a picture.`,
      },
      picture,
    };
  });

/** Null when the bytes aren't UTF-8 text, such as a ProPresenter file, which also ends in .pro. */
const decodeText = (bytes: Uint8Array): string | null => {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return text.includes("\0") ? null : text.replaceAll(LINE_END, "\n").trim();
  } catch {
    return null;
  }
};

/**
 * The text of one file. Its owner's list is read first, so the file is known to belong to the
 * song and Planning Center's download permission is honored; then its link, then the file.
 */
export const readSongFile = (
  input: {
    readonly songId: string;
    readonly fileId: string;
    readonly arrangementId?: string;
    readonly keyId?: string;
    readonly fromPage?: number;
    readonly asPicture?: boolean;
  },
  songs: Pick<SongFilesService, "getAttachmentsPage" | "openChartAttachment">,
  fetch: typeof globalThis.fetch
): Effect.Effect<
  SongFileReading,
  PlanningCenterError | ExternalServiceFailure | InvalidInput | NotFound
> =>
  Effect.gen(function* readFile() {
    const { songId, fileId, arrangementId, keyId, fromPage = 1 } = input;
    if (keyId !== undefined && arrangementId === undefined) {
      return yield* new InvalidInput({
        message: "Send the file's arrangementId with its keyId.",
      });
    }
    let owner = `/services/v2/songs/${songId}`;
    if (arrangementId !== undefined) {
      owner = arrangementPath(songId, arrangementId);
    }
    if (keyId !== undefined) {
      owner = `${owner}/keys/${keyId}`;
    }
    const { data } = yield* songs.getAttachmentsPage(`${owner}/attachments`);
    const resource = data.find(({ id }) => id === fileId);
    const file =
      resource === undefined || !isPlanningCenterPathId(fileId)
        ? null
        : toSongAttachment(resource, keyId ?? null);
    if (file === null) {
      return yield* new NotFound({
        message:
          "That file isn't here. Send its id, arrangementId, and keyId as song_files gave them.",
        resource: "attachment",
      });
    }
    if (!file.downloadable) {
      return yield* new InvalidInput({
        message: "Planning Center doesn't allow this file to be downloaded.",
      });
    }
    if (!isReadable(file)) {
      return yield* new InvalidInput({
        message: "Only PDFs and plain text files can be read.",
      });
    }
    const url = secureLink(
      yield* songs.openChartAttachment(`${owner}/attachments/${fileId}`)
    );
    if (url === null) {
      return yield* new ExternalServiceFailure({
        message: "Planning Center did not return a secure link to this file.",
        service: "planning-center",
      });
    }
    const bytes = yield* readProviderFile(url, fetch);
    if (bytes === null) {
      return yield* new InvalidInput({
        message: "This file is over 8 MB, which is too large to read here.",
      });
    }
    if (isPdf(bytes)) {
      return yield* readPdf(
        file.name,
        bytes,
        fromPage,
        input.asPicture ?? false
      );
    }
    const text = isPlainText(file) ? decodeText(bytes) : null;
    if (text === null) {
      return yield* new InvalidInput({
        message: "This file isn't a PDF or plain text, so it can't be read.",
      });
    }
    if (fromPage > 1) {
      return yield* noPage();
    }
    return {
      answer: {
        name: file.name,
        totalPages: 1,
        pages: [{ page: 1, text: cutPage(text) }],
        nextPage: null,
        note: null,
      },
      picture: null,
    };
  });
