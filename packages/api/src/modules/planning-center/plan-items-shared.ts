import { findIncluded } from "@pcobooster/api/planning-center/utils";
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
  ArrangementOption,
  KeyOption,
  LayoutOption,
  PCResource,
  PlanItem,
  PlanItemArrangement,
  PlanItemKey,
  PlanItemLeader,
  PlanItemNote,
  PlanItemServicePosition,
  PlanItemSong,
  PlanItemType,
  PCRelationship,
  SongCatalogEntry,
} from "@pcobooster/planning-center-models/types";

export const toDate = (value: JsonValue | undefined): Date | null => {
  if (!isString(value) || !value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const toNumberOrNull = (value: JsonValue | undefined): number | null =>
  isNumber(value) && Number.isFinite(value) ? value : null;

const toStringArray = (value: JsonValue | undefined): string[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(
    (item): item is string => isString(item) && item.trim().length > 0
  );
};

const toText = (value: JsonValue | undefined): string =>
  isString(value) ? value : "";

const getKeyDisplayName = (attributes: JsonObject): string => {
  const name = toText(attributes.name).trim();
  if (name) {
    return name;
  }

  const startingKey = isString(attributes.starting_key)
    ? attributes.starting_key.trim()
    : "";
  const endingKey = isString(attributes.ending_key)
    ? attributes.ending_key.trim()
    : "";

  if (startingKey && endingKey && startingKey !== endingKey) {
    return `${startingKey} -> ${endingKey}`;
  }

  return startingKey || endingKey;
};

export const normalizeSongCatalogEntry = (
  resource: PCResource
): SongCatalogEntry => {
  const { attributes } = resource;
  return {
    id: resource.id,
    title: toText(attributes.title),
    author: toText(attributes.author),
    themes: toText(attributes.themes),
    hidden: attributes.hidden === true,
    lastScheduledAt: toDate(attributes.last_scheduled_at),
  };
};

export const normalizePlanItemSong = (
  resource: PCResource | undefined
): PlanItemSong | null => {
  if (!resource) {
    return null;
  }
  const song = normalizeSongCatalogEntry(resource);
  return {
    id: song.id,
    title: song.title,
    author: song.author,
    themes: song.themes,
    lastScheduledAt: song.lastScheduledAt,
  };
};

const toMeter = (value: JsonValue | undefined): string | null => {
  const meter = toText(value).trim();
  return meter === "" ? null : meter;
};

export const normalizePlanItemArrangement = (
  resource: PCResource | undefined
): PlanItemArrangement | null => {
  if (!resource) {
    return null;
  }
  const { attributes } = resource;
  return {
    id: resource.id,
    name: toText(attributes.name),
    sequence: toStringArray(attributes.sequence),
    length: toNumberOrNull(attributes.length),
    archivedAt: toDate(attributes.archived_at),
    bpm: toNumberOrNull(attributes.bpm),
    meter: toMeter(attributes.meter),
  };
};

export const normalizeKeyOption = (resource: PCResource): KeyOption => {
  const { attributes } = resource;
  return {
    id: resource.id,
    name: getKeyDisplayName(attributes),
    startingKey: isString(attributes.starting_key)
      ? attributes.starting_key
      : null,
    endingKey: isString(attributes.ending_key) ? attributes.ending_key : null,
  };
};

export const normalizeArrangementOption = (
  resource: PCResource,
  included: PCResource[]
): ArrangementOption => {
  const { attributes } = resource;
  const keys: KeyOption[] = [];
  for (const item of included) {
    if (item.type === "Key") {
      keys.push(normalizeKeyOption(item));
    }
  }

  return {
    id: resource.id,
    name: toText(attributes.name),
    sequence: toStringArray(attributes.sequence),
    length: toNumberOrNull(attributes.length),
    bpm: toNumberOrNull(attributes.bpm),
    meter: toMeter(attributes.meter),
    archived: isNonEmptyString(attributes.archived_at),
    keys,
  };
};

export const normalizePlanItemKey = (
  resource: PCResource | undefined
): PlanItemKey | null => {
  if (!resource) {
    return null;
  }
  return normalizeKeyOption(resource);
};

export const normalizeLayoutOption = (
  resource: PCResource | undefined
): LayoutOption | null => {
  if (!resource) {
    return null;
  }
  const { attributes } = resource;
  const name =
    (isString(attributes.name) && attributes.name) ||
    (isString(attributes.title) && attributes.title) ||
    "Selected layout";

  return {
    id: resource.id,
    name,
  };
};

export const getSingleRelationshipId = (
  relationship: PCRelationship | undefined
): string | null => {
  const data = relationship?.data;
  if (Array.isArray(data)) {
    return data[0]?.id ?? null;
  }
  return data?.id ?? null;
};

const readPlanItemType = (value: JsonValue | undefined): PlanItemType => {
  if (value === "song" || value === "header" || value === "media") {
    return value;
  }
  return "item";
};

const readServicePosition = (
  value: JsonValue | undefined
): PlanItemServicePosition => {
  if (value === "pre" || value === "post") {
    return value;
  }
  return "during";
};

/** The included resources of a type that point back at the item. */
const includedForItem = (
  included: readonly PCResource[],
  type: string,
  itemId: string
): PCResource[] =>
  included.filter(
    (resource) =>
      resource.type === type &&
      getSingleRelationshipId(resource.relationships?.item) === itemId
  );

export const normalizeItemNote = ({
  id,
  attributes,
}: PCResource): PlanItemNote => ({
  id,
  category: toText(attributes.category_name).trim(),
  content: toText(attributes.content).trim(),
});

const readItemNotes = (
  included: readonly PCResource[],
  itemId: string
): PlanItemNote[] =>
  includedForItem(included, "ItemNote", itemId).flatMap((resource) => {
    const note = normalizeItemNote(resource);
    return note.content === "" ? [] : [note];
  });

const MS_PER_SECOND = 1000;

/** How long the item ran at each time LIVE recorded from start to finish. */
const readLiveLengths = (
  included: readonly PCResource[],
  itemId: string
): number[] =>
  includedForItem(included, "ItemTime", itemId)
    .flatMap(({ attributes }) => {
      const startedAt = toDate(attributes.live_start_at)?.getTime();
      const endedAt = toDate(attributes.live_end_at)?.getTime();
      return attributes.exclude === true ||
        startedAt === undefined ||
        endedAt === undefined ||
        endedAt <= startedAt
        ? []
        : [
            {
              startedAt,
              seconds: Math.round((endedAt - startedAt) / MS_PER_SECOND),
            },
          ];
    })
    .toSorted((a, b) => a.startedAt - b.startedAt)
    .map(({ seconds }) => seconds);

interface ItemAssignment {
  id: string;
  leader: PlanItemLeader;
}

/**
 * The people and positions assigned to lead the item. Unlike notes and times, an included
 * assignment doesn't point back at its item, so the item's own list says which are its.
 */
export const readItemAssignments = (
  resource: PCResource,
  included: PCResource[]
): ItemAssignment[] => {
  const assignments = resource.relationships?.item_assignments?.data;
  if (!Array.isArray(assignments)) {
    return [];
  }
  return assignments.flatMap(({ id }): ItemAssignment[] => {
    const assignable = findIncluded(included, "ItemAssignment", id)
      ?.relationships?.assignable?.data;
    if (!assignable || Array.isArray(assignable)) {
      return [];
    }
    if (assignable.type === "Person") {
      return [{ id, leader: { kind: "person", id: assignable.id } }];
    }
    return assignable.type === "TeamPosition"
      ? [{ id, leader: { kind: "position", id: assignable.id } }]
      : [];
  });
};

export const normalizePlanItem = (
  resource: PCResource,
  included: PCResource[]
): PlanItem => {
  const songId = getSingleRelationshipId(resource.relationships?.song);
  const arrangementId = getSingleRelationshipId(
    resource.relationships?.arrangement
  );
  const keyId = getSingleRelationshipId(resource.relationships?.key);
  const layoutId = getSingleRelationshipId(
    resource.relationships?.selected_layout
  );

  const song = isNonEmptyString(songId)
    ? normalizePlanItemSong(findIncluded(included, "Song", songId))
    : null;
  const arrangement = isNonEmptyString(arrangementId)
    ? normalizePlanItemArrangement(
        findIncluded(included, "Arrangement", arrangementId)
      )
    : null;
  const key = isNonEmptyString(keyId)
    ? normalizePlanItemKey(findIncluded(included, "Key", keyId))
    : null;
  const includedLayout = isNonEmptyString(layoutId)
    ? normalizeLayoutOption(findIncluded(included, "Layout", layoutId))
    : null;
  const layout =
    includedLayout ??
    (isNonEmptyString(layoutId)
      ? { id: layoutId, name: "Selected layout" }
      : null);

  return {
    id: resource.id,
    title: toText(resource.attributes.title),
    itemType: readPlanItemType(resource.attributes.item_type),
    sequence: isNumber(resource.attributes.sequence)
      ? resource.attributes.sequence
      : 0,
    servicePosition: readServicePosition(resource.attributes.service_position),
    length: toNumberOrNull(resource.attributes.length),
    description: toText(resource.attributes.description),
    htmlDetails: toText(resource.attributes.html_details),
    customArrangementSequence: toStringArray(
      resource.attributes.custom_arrangement_sequence
    ),
    song,
    arrangement,
    key,
    layout,
    notes: readItemNotes(included, resource.id),
    liveLengths: readLiveLengths(included, resource.id),
    leaders: readItemAssignments(resource, included).map(
      ({ leader }) => leader
    ),
  };
};
