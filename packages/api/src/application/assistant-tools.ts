/** What an AI assistant can ask: search songs, read a few closely, find a plan, review its set. */
import {
  getCatalogPlan,
  getCatalogPlans,
  getCatalogServiceTypes,
} from "@pcobooster/api/application/catalog";
import { withPlanningCenterFaults } from "@pcobooster/api/application/planning-center-access";
import { OrganizationTimeZone } from "@pcobooster/api/application/planning-center/organization-time-zone";
import { PlanningCenterSongs } from "@pcobooster/api/application/planning-center/songs";
import { listPlanItems } from "@pcobooster/api/application/run-sheet";
import { songCatalogCacheScope } from "@pcobooster/api/application/song-catalog-revision";
import { reviewSet } from "@pcobooster/api/modules/assistant/review-set";
import {
  getSongDetailsForAssistant,
  MAX_DETAILED_SONGS,
} from "@pcobooster/api/modules/assistant/song-details";
import {
  listSongFiles,
  readSongFile,
} from "@pcobooster/api/modules/assistant/song-files";
import { searchSongsForAssistant } from "@pcobooster/api/modules/assistant/song-search";
import { getSongHistory } from "@pcobooster/api/modules/planning-center/song-history";
import { InvalidInput } from "@pcobooster/contracts/faults/invalid-input";
import { NotFound } from "@pcobooster/contracts/faults/not-found";
import { requiredId } from "@pcobooster/contracts/http/schema";
import { formatCalendarDayInTimeZone } from "@pcobooster/planning-center-models/calendar";
import { earlierPlaysOf } from "@pcobooster/planning-center-models/earlier-plays";
import { parseMusicalKey } from "@pcobooster/planning-center-models/key-theory";
import type { MusicalKey } from "@pcobooster/planning-center-models/key-theory";
import type { Plan, PlanItem } from "@pcobooster/planning-center-models/types";
import { Effect, Schema } from "effect";

const MAX_WORDS = 20;
const MAX_WORD_LENGTH = 100;
const DEFAULT_SONGS = 20;
const MAX_SONGS = 50;
const MAX_DAYS = 3650;
const MAX_BPM = 400;
/** Service types one plan search covers; each costs a request. */
const PLAN_SERVICE_TYPES = 12;
const PLAN_CONCURRENCY = 4;
/** Songs whose history one review reads; each costs a request. */
const REVIEWED_HISTORIES = 16;
const HISTORY_CONCURRENCY = 4;

const between = (minimum: number, maximum: number, description: string) =>
  Schema.optionalKey(
    Schema.Int.check(Schema.isBetween({ minimum, maximum })).annotate({
      description,
    })
  );

const planningCenterId = (description: string) =>
  requiredId.check(Schema.isPattern(/^\d+$/u)).annotate({ description });

export const searchSongsInput = Schema.Struct({
  words: Schema.optionalKey(
    Schema.Array(
      Schema.String.check(
        Schema.isMinLength(1),
        Schema.isMaxLength(MAX_WORD_LENGTH)
      )
    )
      .check(Schema.isMaxLength(MAX_WORDS))
      .annotate({
        description:
          "Words, phrases, titles, or authors to look for in each song's title, author, themes, and notes. A song matches when any one of them does, so send many at once. Lyrics are not searched: for a theme or mood, also send titles you know that fit it. Leave out to list every song.",
      })
  ),
  notScheduledForDays: between(
    1,
    MAX_DAYS,
    "Only songs not scheduled in this many days, including songs never scheduled."
  ),
  scheduledWithinDays: between(
    1,
    MAX_DAYS,
    "Only songs scheduled within this many days, including upcoming plans."
  ),
  key: Schema.optionalKey(
    Schema.String.annotate({
      description:
        'Only songs with an arrangement in this key, such as "G" or "F#m".',
    })
  ),
  followsKey: Schema.optionalKey(
    Schema.String.annotate({
      description:
        "Only songs with a key that comes in smoothly after a song ending in this key.",
    })
  ),
  minBpm: between(1, MAX_BPM, "Slowest tempo, in beats per minute."),
  maxBpm: between(1, MAX_BPM, "Fastest tempo, in beats per minute."),
  sort: Schema.optionalKey(
    Schema.Literals(["match", "rested", "recent", "title"]).annotate({
      description:
        '"match" (best match, the default with words), "rested" (longest since scheduled, the default without), "recent", or "title".',
    })
  ),
  limit: between(1, MAX_SONGS, `Songs to return; ${DEFAULT_SONGS} by default.`),
  offset: Schema.optionalKey(
    Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)).annotate({
      description: "The previous answer's nextOffset, to continue it.",
    })
  ),
});

export const songDetailsInput = Schema.Struct({
  songIds: Schema.Array(planningCenterId("A song id from search_songs."))
    .check(Schema.isMinLength(1), Schema.isMaxLength(MAX_DETAILED_SONGS))
    .annotate({ description: `Up to ${MAX_DETAILED_SONGS} song ids.` }),
  lyrics: Schema.optionalKey(
    Schema.Boolean.annotate({
      description: "Include each arrangement's lyrics. Off by default.",
    })
  ),
});

export const songFilesInput = Schema.Struct({
  songId: planningCenterId("A song id from search_songs."),
});

export const readSongFileInput = Schema.Struct({
  songId: planningCenterId("The song the file was listed for."),
  fileId: requiredId.annotate({
    description: "The file's id from song_files.",
  }),
  arrangementId: Schema.optionalKey(
    planningCenterId("The file's arrangementId, when song_files gave one.")
  ),
  keyId: Schema.optionalKey(
    planningCenterId("The file's keyId, when song_files gave one.")
  ),
  fromPage: Schema.optionalKey(
    Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)).annotate({
      description: "The previous answer's nextPage, to continue a long PDF.",
    })
  ),
  asPicture: Schema.optionalKey(
    Schema.Boolean.annotate({
      description:
        "Also attach fromPage (the first page by default) as a picture, to see its layout, such as which words the chords sit over.",
    })
  ),
});

export const findPlansInput = Schema.Struct({
  serviceTypeId: Schema.optionalKey(
    planningCenterId("Only this service type's plans.")
  ),
  startDay: Schema.optionalKey(
    Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/u)).annotate({
      description: "First day, YYYY-MM-DD; today by default. Covers 30 days.",
    })
  ),
});

export const reviewSetInput = Schema.Struct({
  serviceTypeId: planningCenterId("The plan's serviceTypeId from find_plans."),
  planId: planningCenterId("The plan's id from find_plans."),
});

const readKey = (
  value: string | undefined
): Effect.Effect<MusicalKey | null, InvalidInput> => {
  if (value === undefined) {
    return Effect.succeed(null);
  }
  const key = parseMusicalKey(value);
  return key === null
    ? Effect.fail(
        new InvalidInput({
          message: `"${value}" isn't a key. Use a name such as "G", "Bb", or "F#m".`,
        })
      )
    : Effect.succeed(key);
};

export const searchSongs = (input: typeof searchSongsInput.Type) =>
  Effect.gen(function* findSongs() {
    const words = (input.words ?? []).filter((word) => word.trim() !== "");
    const key = yield* readKey(input.key);
    const afterKey = yield* readKey(input.followsKey);
    const cacheScope = yield* songCatalogCacheScope;
    const songs = yield* PlanningCenterSongs;
    const timeZone = yield* yield* OrganizationTimeZone;
    return yield* searchSongsForAssistant(
      {
        words,
        notScheduledForDays: input.notScheduledForDays ?? null,
        scheduledWithinDays: input.scheduledWithinDays ?? null,
        key,
        afterKey,
        minBpm: input.minBpm ?? null,
        maxBpm: input.maxBpm ?? null,
        sort: input.sort ?? (words.length === 0 ? "rested" : "match"),
        limit: input.limit ?? DEFAULT_SONGS,
        offset: input.offset ?? 0,
      },
      { cacheScope, timeZone, now: new Date(), songs }
    );
  }).pipe(withPlanningCenterFaults);

export const readSongDetails = (input: typeof songDetailsInput.Type) =>
  Effect.gen(function* readSongs() {
    const songs = yield* getSongDetailsForAssistant(
      { songIds: input.songIds, lyrics: input.lyrics ?? false },
      new Date(),
      {
        songs: yield* PlanningCenterSongs,
        resolveTimeZone: yield* OrganizationTimeZone,
      }
    );
    return { songs };
  }).pipe(withPlanningCenterFaults);

export const findSongFiles = (input: typeof songFilesInput.Type) =>
  Effect.gen(function* findFiles() {
    return yield* listSongFiles(input.songId, yield* PlanningCenterSongs);
  }).pipe(withPlanningCenterFaults);

export const openSongFile = (input: typeof readSongFileInput.Type) =>
  Effect.gen(function* openFile() {
    return yield* readSongFile(
      input,
      yield* PlanningCenterSongs,
      async (request, init) => await globalThis.fetch(request, init)
    );
  }).pipe(withPlanningCenterFaults);

const toFoundPlan =
  (serviceTypeId: string, service: string, timeZone: string) =>
  ({ id, title, seriesTitle, sortDate }: Plan) => ({
    id,
    serviceTypeId,
    service,
    date:
      sortDate === undefined
        ? null
        : formatCalendarDayInTimeZone(sortDate, timeZone),
    title,
    series: seriesTitle ?? null,
  });

export const findPlans = (input: typeof findPlansInput.Type) =>
  Effect.gen(function* listPlans() {
    const serviceTypes = yield* getCatalogServiceTypes;
    const timeZone = yield* yield* OrganizationTimeZone;
    const wanted =
      input.serviceTypeId === undefined
        ? serviceTypes
        : serviceTypes.filter(({ id }) => id === input.serviceTypeId);
    const plans = yield* Effect.forEach(
      wanted.slice(0, PLAN_SERVICE_TYPES),
      ({ id, name }) =>
        Effect.map(
          getCatalogPlans({
            serviceTypeId: id,
            startDay:
              input.startDay ??
              formatCalendarDayInTimeZone(new Date(), timeZone),
            days: "30",
          }),
          (found) => found.map(toFoundPlan(id, name, timeZone))
        ),
      { concurrency: PLAN_CONCURRENCY }
    );
    return {
      plans: plans
        .flat()
        .toSorted((a, b) => (a.date ?? "").localeCompare(b.date ?? "")),
      /** Not read by this call: ask for each by its id. */
      serviceTypesNotRead: wanted
        .slice(PLAN_SERVICE_TYPES)
        .map(({ id, name }) => ({ id, name })),
    };
  }).pipe(withPlanningCenterFaults);

/** When the plan's songs were last on a plan before it, in any service. */
const readEarlierPlays = (items: readonly PlanItem[], planDate: Date) =>
  Effect.gen(function* readHistories() {
    const songs = yield* PlanningCenterSongs;
    const resolveTimeZone = yield* OrganizationTimeZone;
    const timeZone = yield* resolveTimeZone;
    const now = new Date();
    const songIds = [
      ...new Set(items.flatMap(({ song }) => (song === null ? [] : [song.id]))),
    ].slice(0, REVIEWED_HISTORIES);
    const histories = yield* Effect.forEach(
      songIds,
      (songId) =>
        Effect.map(
          getSongHistory(songId, now, { songs, resolveTimeZone }),
          // A review tells how recent a song is, not whether it is new.
          (history) => [songId, { ...history, lastBefore: null }] as const
        ),
      { concurrency: HISTORY_CONCURRENCY }
    );
    return earlierPlaysOf(new Map(histories), planDate, timeZone);
  });

export const reviewPlanSet = (input: typeof reviewSetInput.Type) =>
  Effect.gen(function* reviewPlan() {
    const [plan, items] = yield* Effect.all(
      [getCatalogPlan(input), listPlanItems(input)],
      { concurrency: "unbounded" }
    );
    if (plan === null) {
      return yield* Effect.fail(
        new NotFound({ message: "That plan doesn't exist.", resource: "plan" })
      );
    }
    const timeZone = yield* yield* OrganizationTimeZone;
    const { date, title, series } = toFoundPlan(
      input.serviceTypeId,
      "",
      timeZone
    )(plan);
    const planDate = plan.sortDate ?? null;
    const earlierPlays =
      planDate === null
        ? new Map<string, Date | null>()
        : yield* readEarlierPlays(items, planDate);
    return {
      date,
      title,
      series,
      ...reviewSet(items, planDate, earlierPlays),
    };
  }).pipe(withPlanningCenterFaults);
