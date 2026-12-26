import type { PlanFile } from "@pcobooster/contracts/http/plan-files";
import type { PlanItem } from "@pcobooster/planning-center-models/types";
import { queryOptions } from "@tanstack/react-query";
import type { QueryClient, QueryKey } from "@tanstack/react-query";

import type { SavedSet } from "../../app-shell/local-query-data";
import { planReads } from "../plan/reads";
import type { PlanIds, PlanReadContext } from "../plan/reads";
import { secureUrl, PreviewError } from "../songs/previews";
import type { PreviewFiles, PreviewWriter } from "../songs/previews";
import { songsReads } from "../songs/reads";
import {
  filesToSave,
  itemHasChartText,
  savedFilePlace,
  savedFileUri,
} from "./saved-files";

const DAY_MS = 24 * 60 * 60 * 1000;
/** A set is kept through its weekend, for a second service or a look back. */
const KEPT_AFTER_PLAN_MS = 3 * DAY_MS;
const KEPT_WITHOUT_DATE_MS = 30 * DAY_MS;
/** Two at a time keeps a save behind whatever the person opens meanwhile. */
const DOWNLOADS_AT_ONCE = 2;

/** The sets saved on this device for the account, newest first. Local data, never fetched. */
export const savedSetsQuery = (scope: string) => {
  const queryKey = [scope, "practice.savedSets"] as const;
  return queryOptions({
    queryKey,
    queryFn: ({ client }): readonly SavedSet[] =>
      client.getQueryData<readonly SavedSet[]>(queryKey) ?? [],
    networkMode: "always",
    staleTime: Number.POSITIVE_INFINITY,
  });
};

export interface SaveProgress {
  readonly done: number;
  readonly total: number;
}

/** A save under way; not a procedure result, so it never reaches the disk. */
export const savingQuery = (scope: string, planId: string) => {
  const queryKey = [scope, "practice.saving", planId] as const;
  return queryOptions<
    SaveProgress | null,
    Error,
    SaveProgress | null,
    typeof queryKey
  >({
    queryKey,
    queryFn: ({ client }) =>
      client.getQueryData<SaveProgress | null>(queryKey) ?? null,
    networkMode: "always",
    staleTime: Number.POSITIVE_INFINITY,
  });
};

/** What a person needs around a saved plan to reach it with no connection. */
const SURROUNDING_READS: ReadonlySet<unknown> = new Set([
  "access.me",
  "accounts.list",
  "catalog.organization",
  "catalog.plans",
  "catalog.serviceTypes",
  "features.status",
  "people.mySchedule",
  "people.myScheduledPlans",
  "practice.savedSets",
]);
const PLAN_READS: ReadonlySet<unknown> = new Set([
  "catalog.plan",
  "planItems.list",
  "planTimes.list",
]);

const songIds = (items: readonly PlanItem[]): string[] => [
  ...new Set(
    items.flatMap((item) => (item.song === null ? [] : [item.song.id]))
  ),
];

const savedItems = (
  cache: QueryClient,
  scope: string,
  { serviceTypeId, planId }: PlanIds
): readonly PlanItem[] =>
  cache.getQueryData<readonly PlanItem[]>([
    scope,
    "planItems.list",
    serviceTypeId,
    planId,
  ]) ?? [];

/** Picks the reads a saved set needs out of the account's cache. */
export const keptForSavedSets = (
  cache: QueryClient,
  scope: string
): ((key: QueryKey) => boolean) => {
  const sets = cache.getQueryData(savedSetsQuery(scope).queryKey) ?? [];
  const plans = new Set<unknown>(sets.map((set) => set.planId));
  const songs = new Set<unknown>(
    sets.flatMap((set) => songIds(savedItems(cache, scope, set)))
  );
  return ([owner, tag, first, second]) =>
    owner === scope &&
    (SURROUNDING_READS.has(tag) ||
      (PLAN_READS.has(tag) && plans.has(second)) ||
      (tag === "chordCharts.song" && songs.has(first)));
};

export type SavedSetState = "none" | "saved" | "changed";

/**
 * Whether the plan's songs are all on the device. "Changed" means the plan has since gained a
 * song, or the system cleared a recording to make room, so saving again would fetch something.
 */
export const savedSetState = (
  cache: QueryClient,
  scope: string,
  files: PreviewFiles,
  ids: PlanIds
): SavedSetState => {
  const set = (cache.getQueryData(savedSetsQuery(scope).queryKey) ?? []).find(
    (candidate) => candidate.planId === ids.planId
  );
  if (set === undefined) {
    return "none";
  }
  const savedSongs = new Set(set.songIds);
  const complete =
    set.files.every((file) => savedFileUri(files, scope, ids, file) !== null) &&
    songIds(savedItems(cache, scope, ids)).every((id) => savedSongs.has(id));
  return complete ? "saved" : "changed";
};

const listFiles = async (
  { client }: PlanReadContext,
  { serviceTypeId, planId }: PlanIds
): Promise<PlanFile[]> => {
  const files: PlanFile[] = [];
  let offset: number | null = 0;
  while (offset !== null) {
    const start: number = offset;
    // Each page says where the next one starts.
    // eslint-disable-next-line no-await-in-loop
    const page = await client.run((api) =>
      api.planFiles.list({
        params: { serviceTypeId, planId },
        query: start === 0 ? {} : { offset: String(start) },
      })
    );
    files.push(...page.files);
    offset = page.nextOffset;
  }
  return files;
};

/** Runs `work` over `entries` a few at a time, and answers how many failed. */
const runEach = async <Entry>(
  entries: readonly Entry[],
  work: (entry: Entry) => Promise<void>,
  onDone: () => void
): Promise<number> => {
  const queue = [...entries];
  let failed = 0;
  const worker = async () => {
    for (
      let entry = queue.shift();
      entry !== undefined;
      entry = queue.shift()
    ) {
      try {
        // Each worker takes the next entry only when it has finished one.
        // eslint-disable-next-line no-await-in-loop
        await work(entry);
      } catch {
        failed += 1;
      }
      onDone();
    }
  };
  await Promise.all(Array.from({ length: DOWNLOADS_AT_ONCE }, worker));
  return failed;
};

const saveFile = async (
  { client, scope }: PlanReadContext,
  previews: PreviewFiles,
  writer: PreviewWriter,
  ids: PlanIds,
  file: PlanFile
): Promise<void> => {
  if (savedFileUri(previews, scope, ids, file) !== null) {
    return;
  }
  const link = await client.run((api) =>
    api.planFiles.open({
      params: {
        serviceTypeId: ids.serviceTypeId,
        planId: ids.planId,
        attachmentId: file.id,
      },
      query: {},
    })
  );
  const url = secureUrl(link.url);
  if (url === null) {
    throw new PreviewError("insecure-link");
  }
  const { folder, name } = savedFilePlace(ids, file);
  await writer.download(folder, name, url);
};

const forgetFiles = (
  previews: PreviewFiles,
  scope: string,
  set: SavedSet,
  keep: readonly PlanFile[] = []
) => {
  const kept = new Set(keep.map((file) => file.id));
  for (const file of set.files) {
    const uri = savedFileUri(previews, scope, set, file);
    if (uri !== null && !kept.has(file.id)) {
      previews.discard(uri);
    }
  }
};

export interface SaveSetInput {
  readonly context: PlanReadContext;
  readonly cache: QueryClient;
  readonly previews: PreviewFiles;
  readonly ids: PlanIds;
  readonly now: Date;
  /** Writes the account's saved sets to the disk (`saved-set-storage.ts`). */
  readonly persist: () => Promise<void>;
}

/**
 * Saves every song of a plan to the device: its chart, recordings, and the reads around it. What
 * is already there isn't fetched again. Answers how many charts and files didn't save.
 */
export const saveSet = async ({
  context,
  cache,
  previews,
  ids,
  now,
  persist,
}: SaveSetInput): Promise<number> => {
  const { scope } = context;
  const progress = savingQuery(scope, ids.planId).queryKey;
  const report = (value: SaveProgress | null) => {
    cache.setQueryData<SaveProgress | null>(progress, value);
  };
  // One writer for the whole save, so signing out midway refuses every file still to come.
  const writer = previews.begin(scope, new AbortController().signal);
  report({ done: 0, total: 0 });
  try {
    const [plan, items, planFiles] = await Promise.all([
      cache.query(planReads.plan(context, ids)),
      cache.query({ ...planReads.items(context, ids), staleTime: 0 }),
      listFiles(context, ids),
    ]);
    const songs = songIds(items);
    let done = 0;
    let total = songs.length;
    const step = () => {
      done += 1;
      report({ done, total });
    };
    report({ done, total });
    const savedSongs: string[] = [];
    const failedCharts = await runEach(
      songs,
      async (songId) => {
        await cache.query(songsReads.chart(context, songId));
        savedSongs.push(songId);
      },
      step
    );
    const files = filesToSave(planFiles, items, (item) =>
      itemHasChartText(
        item,
        cache.getQueryData(
          songsReads.chart(context, item.song?.id ?? "").queryKey
        )?.arrangements ?? []
      )
    );
    total += files.length;
    report({ done, total });
    const failedFiles = await runEach(
      files,
      async (file) => {
        await saveFile(context, previews, writer, ids, file);
      },
      step
    );
    const sortDate = plan?.sortDate?.getTime();
    const saved: SavedSet = {
      serviceTypeId: ids.serviceTypeId,
      planId: ids.planId,
      songIds: savedSongs,
      files,
      keepUntil:
        sortDate === undefined
          ? now.getTime() + KEPT_WITHOUT_DATE_MS
          : sortDate + KEPT_AFTER_PLAN_MS,
    };
    const others: SavedSet[] = [];
    for (const set of cache.getQueryData(savedSetsQuery(scope).queryKey) ??
      []) {
      if (set.planId === ids.planId) {
        forgetFiles(previews, scope, set, files);
      } else if (set.keepUntil < now.getTime()) {
        forgetFiles(previews, scope, set);
      } else {
        others.push(set);
      }
    }
    cache.setQueryData(savedSetsQuery(scope).queryKey, [saved, ...others]);
    await persist();
    return failedCharts + failedFiles;
  } finally {
    report(null);
  }
};

/** Takes a saved set off the device. The plan itself still opens as any other does. */
export const removeSavedSet = async ({
  scope,
  cache,
  previews,
  planId,
  persist,
}: {
  readonly scope: string;
  readonly cache: QueryClient;
  readonly previews: PreviewFiles;
  readonly planId: string;
  readonly persist: () => Promise<void>;
}): Promise<void> => {
  const { queryKey } = savedSetsQuery(scope);
  const sets = cache.getQueryData(queryKey) ?? [];
  for (const set of sets) {
    if (set.planId === planId) {
      forgetFiles(previews, scope, set);
    }
  }
  cache.setQueryData(
    queryKey,
    sets.filter((set) => set.planId !== planId)
  );
  await persist();
};
