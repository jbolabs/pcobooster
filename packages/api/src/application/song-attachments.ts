import type { ApplicationFault } from "@pcobooster/api/application/errors";
import {
  explainPlanningCenterDenial,
  withPlanningCenterFaults,
} from "@pcobooster/api/application/planning-center-access";
import { PlanningCenterSongs } from "@pcobooster/api/application/planning-center/songs";
import {
  addSongAttachment,
  addSongLink,
  getSongAttachmentLink,
  getSongAttachments,
  removeSongAttachment,
} from "@pcobooster/api/modules/planning-center/song-attachments";
import type {
  SongAttachment,
  SongAttachmentAddInput,
  SongAttachmentLink,
  SongAttachmentLinkInput,
  SongAttachmentRemoveInput,
  SongAttachments,
  SongAttachmentsInput,
  SongLinkAddInput,
} from "@pcobooster/api/modules/planning-center/song-attachments";
import { InvalidInput } from "@pcobooster/contracts/faults/invalid-input";
import { MAX_SONG_FILE_MB } from "@pcobooster/contracts/http/songs";
import { Effect, Stream } from "effect";
import { HttpApiError } from "effect/http-api";

const viewDenied = explainPlanningCenterDenial(
  "Your Planning Center account can’t view songs in Services. Ask a Services administrator for access."
);

const editDenied = explainPlanningCenterDenial(
  "Your Planning Center account can’t change songs in Services. Ask a Services administrator for access."
);

/** An arrangement's files and its keys' files, read only. */
export const readSongAttachments = (
  input: SongAttachmentsInput
): Effect.Effect<SongAttachments, ApplicationFault, PlanningCenterSongs> =>
  Effect.gen(function* readAttachments() {
    const songsService = yield* PlanningCenterSongs;
    return yield* getSongAttachments(input, songsService);
  }).pipe(viewDenied, withPlanningCenterFaults);

/** A short-lived link to one stored file, for the device to open without credentials. */
export const readSongAttachmentLink = (
  input: SongAttachmentLinkInput
): Effect.Effect<SongAttachmentLink, ApplicationFault, PlanningCenterSongs> =>
  Effect.gen(function* openAttachment() {
    const songsService = yield* PlanningCenterSongs;
    return yield* getSongAttachmentLink(
      input,
      songsService,
      async (request, init) => await globalThis.fetch(request, init)
    );
  }).pipe(viewDenied, withPlanningCenterFaults);

/**
 * Adds one file to a song. The whole file arrives before Planning Center hears of it, so a
 * connection that drops leaves nothing behind.
 */
export const addFileToSong = (
  input: SongAttachmentAddInput,
  body: Stream.Stream<Uint8Array, unknown>
): Effect.Effect<SongAttachment, ApplicationFault, PlanningCenterSongs> =>
  Effect.gen(function* addFile() {
    const songsService = yield* PlanningCenterSongs;
    const bytes = yield* body.pipe(
      // A copy a File can hold; each chunk read is let go as it is copied.
      Stream.map((chunk) => new Uint8Array(chunk)),
      Stream.runCollect,
      Effect.catch((error) =>
        HttpApiError.HttpApiPayloadTooLarge.is(error)
          ? Effect.fail(
              new InvalidInput({
                message: `Files can be up to ${MAX_SONG_FILE_MB} MB.`,
              })
            )
          : Effect.die(error)
      )
    );
    return yield* addSongAttachment(input, bytes, songsService);
  }).pipe(editDenied, withPlanningCenterFaults);

export const addLinkToSong = (
  input: SongLinkAddInput
): Effect.Effect<SongAttachment, ApplicationFault, PlanningCenterSongs> =>
  Effect.gen(function* addLink() {
    const songsService = yield* PlanningCenterSongs;
    return yield* addSongLink(input, songsService);
  }).pipe(editDenied, withPlanningCenterFaults);

export const removeFileFromSong = (
  input: SongAttachmentRemoveInput
): Effect.Effect<void, ApplicationFault, PlanningCenterSongs> =>
  Effect.gen(function* removeFile() {
    const songsService = yield* PlanningCenterSongs;
    yield* removeSongAttachment(input, songsService);
  }).pipe(editDenied, withPlanningCenterFaults);
